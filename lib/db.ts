import { createSql } from './pg-sql'
import { SEED_OPTIONS, SEED_PRODUCTS } from './seed'
import { storeDataUrl } from './images'
import { normalizeImageSrc } from './img-src'
import { withCleanImages } from './gallery'
import type { BuilderOption, Product } from './types'

function connection() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new Error('DATABASE_URL تنظیم نشده است (فایل .env در پوشهٔ سایت را ببینید).')
  return createSql(url)
}

/**
 * نشانگر نسخهٔ اسکیما در جدول meta. اگر باشد، init در cold start فقط «یک» کوئری سبک می‌زند (نه ~۳۰ دستور DDL + مهاجرت + seed).
 * ⚠️ هر وقت DDL تازه به init اضافه کردید این مقدار را عوض کنید تا یک‌بار دوباره اجرا شود.
 */
const SCHEMA_KEY = 'schema:2026-11-v8'

async function init() {
  const sql = connection()
  try {
    const done = await sql`SELECT 1 FROM meta WHERE key = ${SCHEMA_KEY} LIMIT 1`
    if (done.length > 0) return
  } catch {
    // جدول meta هنوز نیست (دیتابیس تازه) ⇒ اسکیما کامل ساخته می‌شود
  }
  // همهٔ DDLها در «یک» درخواست شبکه‌ای (به‌جای ده‌ها رفت‌وبرگشت در هر cold start)
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS meta (key text PRIMARY KEY)`,
    sql`CREATE TABLE IF NOT EXISTS products (id text PRIMARY KEY, position bigserial, data jsonb NOT NULL)`,
    sql`CREATE TABLE IF NOT EXISTS options (id text PRIMARY KEY, position bigserial, data jsonb NOT NULL)`,
    sql`CREATE TABLE IF NOT EXISTS orders (
      id text PRIMARY KEY,
      code text NOT NULL UNIQUE,
      phone text NOT NULL,
      status text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      data jsonb NOT NULL
    )`,
    sql`CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC)`,
    sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS request_id text`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS orders_request_id_idx ON orders (request_id) WHERE request_id IS NOT NULL`,
    sql`CREATE TABLE IF NOT EXISTS images (id text PRIMARY KEY, mime text NOT NULL, b64 text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
    sql`CREATE TABLE IF NOT EXISTS reference_uploads (id text PRIMARY KEY, mime text NOT NULL, b64 text NOT NULL, order_id text, created_at timestamptz NOT NULL DEFAULT now())`,
    sql`CREATE INDEX IF NOT EXISTS reference_uploads_orphan_idx ON reference_uploads (created_at) WHERE order_id IS NULL`,
    // دفتر حرکت موجودی: هر بازگشت موجودی برای هر (سفارش، محصول) فقط «یک‌بار» ثبت می‌شود (محدودیت UNIQUE در خود دیتابیس)
    sql`CREATE TABLE IF NOT EXISTS stock_movements (
      id bigserial PRIMARY KEY,
      order_id text NOT NULL,
      product_id text NOT NULL,
      delta integer NOT NULL,
      reason text NOT NULL CHECK (reason IN ('order_rejected', 'order_placed', 'manual')),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (order_id, product_id, reason)
    )`,
    sql`CREATE INDEX IF NOT EXISTS stock_movements_product_idx ON stock_movements (product_id, created_at DESC)`,
    // رخدادهای رفتار کاربر (ناشناس؛ بدون موبایل/نام) برای داشبورد تحلیلی — migrations/002
    sql`CREATE TABLE IF NOT EXISTS analytics_events (
      id bigserial PRIMARY KEY,
      at timestamptz NOT NULL DEFAULT now(),
      visitor_id text NOT NULL,
      session_id text NOT NULL,
      event text NOT NULL CHECK (event IN ('page_view','product_view','add_to_cart','remove_from_cart','checkout_start','studio_start','order_placed')),
      product_id text,
      qty integer,
      value bigint NOT NULL DEFAULT 0,
      path text
    )`,
    sql`CREATE INDEX IF NOT EXISTS analytics_events_at_idx ON analytics_events (at DESC)`,
    sql`CREATE INDEX IF NOT EXISTS analytics_events_session_idx ON analytics_events (session_id, at)`,
    sql`CREATE INDEX IF NOT EXISTS analytics_events_event_idx ON analytics_events (event, at DESC)`,
    sql`CREATE INDEX IF NOT EXISTS analytics_events_visitor_idx ON analytics_events (visitor_id, at)`,
    // تاریخچهٔ تغییر وضعیت سفارش (برای میانگین زمان تحویل و ردیابی fulfillment)
    sql`CREATE TABLE IF NOT EXISTS order_status_log (
      id bigserial PRIMARY KEY,
      order_id text NOT NULL,
      status text NOT NULL,
      at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE INDEX IF NOT EXISTS order_status_log_order_idx ON order_status_log (order_id, at)`,
    sql`CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status)`,
    // کدهای تخفیف + دفتر استفاده (UNIQUE (code, phone_key): هر شماره یک‌بار، یا هر سفارش یک‌بار برای کدهای چندبارمصرف)
    sql`CREATE TABLE IF NOT EXISTS promo_codes (code text PRIMARY KEY, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
    sql`CREATE TABLE IF NOT EXISTS promo_redemptions (
      code text NOT NULL,
      phone_key text NOT NULL,
      order_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (code, phone_key),
      UNIQUE (code, order_id)
    )`,
    sql`CREATE TABLE IF NOT EXISTS rate_limits (key text NOT NULL, at timestamptz NOT NULL DEFAULT now())`,
    sql`CREATE INDEX IF NOT EXISTS rate_limits_idx ON rate_limits (key, at DESC)`,
    // مشتریان: کاربران ثبت‌نام‌شده (registered) + مهمانانی که هنگام خرید قوانین را پذیرفته‌اند. رضایت پیامک جدا و با زمان ثبت می‌شود — migrations/003
    sql`CREATE TABLE IF NOT EXISTS customers (
      phone text PRIMARY KEY,
      name text NOT NULL,
      registered boolean NOT NULL DEFAULT false,
      terms_accepted_at timestamptz,
      sms_consent boolean NOT NULL DEFAULT false,
      sms_consent_at timestamptz,
      source text NOT NULL DEFAULT 'register',
      created_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE INDEX IF NOT EXISTS customers_created_idx ON customers (created_at DESC)`,
    // قرعه‌کشی زنده
    sql`CREATE TABLE IF NOT EXISTS lottery_draws (
      id text PRIMARY KEY,
      title text NOT NULL,
      prize text NOT NULL,
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'drawn', 'cancelled')),
      created_at timestamptz NOT NULL DEFAULT now(),
      drawn_at timestamptz,
      reveal_at timestamptz,
      winner_phone text,
      winner_name text
    )`,
    sql`CREATE TABLE IF NOT EXISTS lottery_entries (
      draw_id text NOT NULL,
      phone text NOT NULL,
      name text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (draw_id, phone)
    )`,
    // گردونه شانس: تنظیمات (یک ردیف) + دفتر چرخش‌ها (هر شماره در هر دوره فقط یک‌بار)
    sql`CREATE TABLE IF NOT EXISTS wheel_settings (key text PRIMARY KEY, data jsonb NOT NULL)`,
    sql`CREATE TABLE IF NOT EXISTS wheel_spins (
      id bigserial PRIMARY KEY,
      campaign text NOT NULL,
      phone text NOT NULL,
      name text NOT NULL,
      prize_id text NOT NULL,
      label text NOT NULL,
      kind text NOT NULL,
      promo_code text,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (campaign, phone)
    )`,
    sql`CREATE INDEX IF NOT EXISTS wheel_spins_recent_idx ON wheel_spins (created_at DESC)`,
    // پشتیبانی: کارشناسان، تیکت/گفتگوی زنده، پیام‌ها — migrations/004
    sql`CREATE TABLE IF NOT EXISTS support_agents (
      id text PRIMARY KEY,
      name text NOT NULL,
      title text NOT NULL DEFAULT '',
      color text NOT NULL DEFAULT '#e23b4e',
      status text NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'away', 'offline')),
      last_seen timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE TABLE IF NOT EXISTS support_tickets (
      id text PRIMARY KEY,
      code text NOT NULL UNIQUE,
      channel text NOT NULL CHECK (channel IN ('chat', 'ticket')),
      name text NOT NULL,
      phone text NOT NULL,
      subject text NOT NULL DEFAULT '',
      category text NOT NULL DEFAULT 'other',
      order_code text,
      status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
      token_hash text NOT NULL,
      assigned_agent text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets (status, updated_at DESC)`,
    sql`CREATE INDEX IF NOT EXISTS support_tickets_phone_idx ON support_tickets (phone)`,
    sql`CREATE TABLE IF NOT EXISTS support_messages (
      id bigserial PRIMARY KEY,
      ticket_id text NOT NULL,
      sender text NOT NULL CHECK (sender IN ('customer', 'agent', 'system')),
      agent_id text,
      agent_name text,
      body text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE INDEX IF NOT EXISTS support_messages_ticket_idx ON support_messages (ticket_id, id)`,
    // کیف پول + دفتر تراکنش (هر تراکنش با (phone, reason, ref) یکتاست ⇒ تکرار/دوباره‌زدن اثر دوباره ندارد) و کد دعوت — migrations/005
    sql`CREATE TABLE IF NOT EXISTS wallets (
      phone text PRIMARY KEY,
      balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`,
    sql`CREATE TABLE IF NOT EXISTS wallet_ledger (
      id bigserial PRIMARY KEY,
      phone text NOT NULL,
      delta bigint NOT NULL,
      reason text NOT NULL,
      ref text NOT NULL,
      note text NOT NULL DEFAULT '',
      by_admin text,
      balance_after bigint NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (phone, reason, ref)
    )`,
    sql`CREATE INDEX IF NOT EXISTS wallet_ledger_phone_idx ON wallet_ledger (phone, id DESC)`,
    sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS invite_code text`,
    sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS invited_by text`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS customers_invite_code_idx ON customers (invite_code) WHERE invite_code IS NOT NULL`,
    // حساب همکاران (نقش + دسترسی‌های قابل‌تغییر) و گزارش فعالیت‌ها برای نظارت — migrations/006
    sql`CREATE TABLE IF NOT EXISTS staff (
      id text PRIMARY KEY,
      username text NOT NULL UNIQUE,
      display_name text NOT NULL,
      role text NOT NULL DEFAULT 'custom',
      role_label text NOT NULL DEFAULT '',
      permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
      password_hash text NOT NULL,
      active boolean NOT NULL DEFAULT true,
      note text NOT NULL DEFAULT '',
      created_by text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      last_login_at timestamptz
    )`,
    sql`CREATE TABLE IF NOT EXISTS audit_log (
      id bigserial PRIMARY KEY,
      at timestamptz NOT NULL DEFAULT now(),
      actor text NOT NULL,
      actor_kind text NOT NULL DEFAULT 'staff',
      action text NOT NULL,
      target text NOT NULL DEFAULT '',
      detail text NOT NULL DEFAULT '',
      ip text NOT NULL DEFAULT ''
    )`,
    sql`CREATE INDEX IF NOT EXISTS audit_log_id_idx ON audit_log (id DESC)`,
    sql`CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log (actor, id DESC)`,
    // v7 — مهاجرت 007: کارشناس پشتیبانی متصل به حساب همکار، آواتار/عکس پروفایل مشتری، شهر مشتری
    sql`ALTER TABLE support_agents ADD COLUMN IF NOT EXISTS staff_username text`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS support_agents_staff_idx ON support_agents (staff_username) WHERE staff_username IS NOT NULL`,
    sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS avatar_icon text`,
    sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS city text`,
    sql`CREATE TABLE IF NOT EXISTS customer_avatars (
      phone text PRIMARY KEY,
      mime text NOT NULL DEFAULT 'image/webp',
      b64 text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`,
  ])

  // داده‌های اولیه فقط یک‌بار کاشته می‌شوند (حتی اگر مدیر بعداً همه را پاک کند، دوباره برنمی‌گردند)
  // مهاجرت یک‌باره: تصاویر base64 قدیمی داخل JSON محصولات/گزینه‌ها ⇒ جدول images + آدرس کوتاه
  for (const table of ['products', 'options'] as const) {
    const rows =
      table === 'products'
        ? await sql`SELECT id, data FROM products WHERE data->>'image' LIKE 'data:%'`
        : await sql`SELECT id, data FROM options WHERE data->>'image' LIKE 'data:%'`
    for (const r of rows) {
      const data = r.data as { image: string }
      const url = await storeDataUrl(sql as never, data.image)
      const next = JSON.stringify({ ...data, image: url ?? (table === 'products' ? '' : undefined) })
      if (table === 'products') await sql`UPDATE products SET data = ${next}::jsonb WHERE id = ${r.id as string}`
      else await sql`UPDATE options SET data = ${next}::jsonb WHERE id = ${r.id as string}`
    }
  }

  // v8 — مهاجرت یک‌باره: حذف تصویر پیش‌فرض قدیمی (کیک صورتی توت‌فرنگی) از کاور و گالری محصولات ذخیره‌شده.
  // اگر کاور حذف شود عکس بعدی گالری کاور می‌شود؛ اگر عکسی نماند، محصول «بدون تصویر» (image = '') می‌شود.
  const staleProducts = await sql`SELECT id, data FROM products WHERE data::text ILIKE '%images/cake-strawberry%'`
  for (const r of staleProducts) {
    const next = JSON.stringify(withCleanImages(r.data as Product))
    await sql`UPDATE products SET data = ${next}::jsonb WHERE id = ${r.id as string}`
  }

  const first = await sql`INSERT INTO meta (key) VALUES ('seeded') ON CONFLICT DO NOTHING RETURNING key`
  if (first.length > 0) {
    await sql.transaction([
      ...SEED_PRODUCTS.map((p) => sql`INSERT INTO products (id, data) VALUES (${p.id}, ${JSON.stringify(p)}::jsonb) ON CONFLICT DO NOTHING`),
      ...SEED_OPTIONS.map((o) => sql`INSERT INTO options (id, data) VALUES (${o.id}, ${JSON.stringify(o)}::jsonb) ON CONFLICT DO NOTHING`),
    ])
  }

  // v3: گزینه‌های «شکل کیک» برای دیتابیس‌های موجود (فقط یک‌بار؛ اگر مدیر بعداً حذفشان کند برنمی‌گردند)
  const shapesSeeded = await sql`INSERT INTO meta (key) VALUES ('seeded-shapes') ON CONFLICT DO NOTHING RETURNING key`
  if (shapesSeeded.length > 0) {
    await sql.transaction(
      SEED_OPTIONS.filter((o) => o.group === 'shape').map((o) => sql`INSERT INTO options (id, data) VALUES (${o.id}, ${JSON.stringify(o)}::jsonb) ON CONFLICT DO NOTHING`),
    )
  }

  await sql`INSERT INTO meta (key) VALUES (${SCHEMA_KEY}) ON CONFLICT DO NOTHING`
}

let ready: Promise<void> | null = null

/** کلاینت SQL آمادهٔ استفاده؛ در اولین فراخوانی جداول را می‌سازد. */
export async function db() {
  // اگر دو instance هم‌زمان جدول بسازند یکی ممکن است خطا بگیرد؛ یک بار دوباره تلاش می‌کنیم
  ready ??= init()
    .catch(() => init())
    .catch((e) => {
      ready = null
      throw e
    })
  await ready
  return connection()
}

export async function getCatalog(): Promise<{ products: Product[]; options: BuilderOption[] }> {
  const sql = await db()
  const [p, o] = await Promise.all([
    sql`SELECT data FROM products ORDER BY position`,
    sql`SELECT data FROM options ORDER BY position`,
  ])
  // ردیف‌های قدیمی ممکن است هنوز به /images/*.png اشاره کنند؛ به WebP نگاشت می‌شوند
  const fix = <T extends { image?: string; gallery?: string[] }>(x: T): T => {
    const out = x.image ? { ...x, image: normalizeImageSrc(x.image) } : x
    return Array.isArray(out.gallery) ? { ...out, gallery: out.gallery.map((g) => normalizeImageSrc(g)) } : out
  }
  // محصولات: علاوه بر نگاشت، تصویر پیش‌فرض حذف‌شدهٔ قدیمی (اگر هنوز جایی در دیتابیس مانده) هرگز به مشتری/ادمین نمی‌رسد
  return { products: p.map((r) => withCleanImages(fix(r.data as Product))), options: o.map((r) => fix(r.data as BuilderOption)) }
}

// کش کوتاه‌مدت درون‌حافظه‌ای (هر instance) برای رندر layout تا هر بازدید صفحه یک کوئری دیتابیس نباشد.
// ثبت سفارش همیشه مستقیم از دیتابیس می‌خواند؛ /api/catalog با کش کوتاه CDN سرو می‌شود و پنل مدیر از /api/admin/catalog (بدون کش) می‌خواند.
const CATALOG_TTL_MS = 10_000
let catalogCache: { at: number; data: Awaited<ReturnType<typeof getCatalog>> } | null = null
export function invalidateCatalogCache() {
  catalogCache = null
}

/** برای layout: اگر دیتابیس در دسترس نبود، سایت با داده‌های اولیه بالا بیاید. */
export async function getCatalogSafe() {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.data
  try {
    const data = await getCatalog()
    catalogCache = { at: Date.now(), data }
    return data
  } catch (e) {
    console.error('[catalog] DB unavailable, falling back to seed:', e)
    return { products: SEED_PRODUCTS, options: SEED_OPTIONS }
  }
}
