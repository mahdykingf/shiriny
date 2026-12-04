import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db, getCatalog, invalidateCatalogCache } from '@/lib/db'
import { storeDataUrl } from '@/lib/images'
import { MAX_PRODUCT_IMAGES, isRemovedDefaultImage, productImages, splitImages } from '@/lib/gallery'
import type { BuilderOption, Product } from '@/lib/types'
import { cleanUnit } from '@/lib/units'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

const CATEGORIES = ['cakes', 'pastries', 'desserts', 'addons']
const GROUPS = ['base', 'shape', 'layers', 'filling', 'frosting', 'drip', 'topping', 'addon']
const MAX_IMAGE = 400_000 // نویسه؛ تصاویر آپلودی قبلاً در مرورگر کوچک می‌شوند

// فقط مسیر داخلی، https یا data-URL تصویر رستری (بدون svg/javascript:)؛ تصویر پیش‌فرض حذف‌شدهٔ قدیمی (کیک صورتی) هرگز پذیرفته نمی‌شود
const safeImage = (v: unknown) => {
  const x = typeof v === 'string' ? v.slice(0, MAX_IMAGE) : ''
  if (isRemovedDefaultImage(x)) return ''
  return /^(\/(?!\/)|https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/.test(x) ? x : ''
}

/** data-URL ⇒ ذخیره در جدول images و جایگزینی با آدرس کوتاه (HTML سبک می‌ماند) */
async function resolveImage(sql: Awaited<ReturnType<typeof db>>, img: string | undefined) {
  if (!img?.startsWith('data:')) return img
  return (await storeDataUrl(sql as never, img)) ?? undefined
}
const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const n = (v: unknown, max = 1e10) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
const id = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null)

function cleanProduct(v: Record<string, unknown>): Product | null {
  const pid = id(v.id)
  if (!pid || !CATEGORIES.includes(String(v.category)) || s(v.name, 120).trim() === '') return null
  const oldPrice = v.oldPrice ? n(v.oldPrice) : undefined
  return {
    id: pid,
    name: s(v.name, 120).trim(),
    category: v.category as Product['category'],
    price: n(v.price),
    stock: n(v.stock, 1e6),
    oldPrice: oldPrice && oldPrice > n(v.price) ? oldPrice : undefined,
    image: safeImage(v.image), // خالی = «بدون تصویر»؛ هیچ تصویر پیش‌فرضی جایگزین نمی‌شود
    description: s(v.description, 500),
    badge: s(v.badge, 30) || undefined,
    ...cleanUnit(v.unit, v.unitValue),
    // عکس‌های بعد از کاور (گالری قابل ورق‌زدن ویترین)؛ برای همهٔ دسته‌ها. تکراری‌ها و خودِ کاور حذف می‌شوند؛ سقف کل = MAX_PRODUCT_IMAGES
    gallery: Array.isArray(v.gallery) ? v.gallery.map(safeImage).filter(Boolean).slice(0, MAX_PRODUCT_IMAGES - 1) : undefined,
  }
}

function cleanOption(v: Record<string, unknown>): BuilderOption | null {
  const oid = id(v.id)
  if (!oid || !GROUPS.includes(String(v.group))) return null
  return {
    id: oid,
    group: v.group as BuilderOption['group'],
    name: s(v.name, 80).trim() || 'گزینه',
    price: n(v.price),
    color: s(v.color, 40) || '#f7b6cc',
    meta: s(v.meta, 30) || undefined,
    image: safeImage(v.image) || undefined,
    note: s(v.note, 120) || undefined,
  }
}

/** خواندن تازهٔ کاتالوگ برای پنل مدیر (بدون هیچ کش؛ مبنای ذخیرهٔ تفاضلی موجودی) */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'products')
  if (guard.denied) return guard.denied
  try {
    return NextResponse.json(await getCatalog(), { headers })
  } catch (e) {
    console.error('[GET /api/admin/catalog]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}

/**
 * body: { kind: 'product' | 'option', item, stockBase?: number }
 *
 * stockBase = موجودی محصول در لحظه‌ای که پنل آن را خوانده است. اگر فرستاده شود، موجودی «تفاضلی» ذخیره می‌شود:
 *   موجودی جدید = موجودی فعلی دیتابیس + (موجودی ویرایش‌شده − stockBase)
 * بدین ترتیب ویرایش قیمت/عکس با داده‌ی کهنه، موجودیِ تغییرکرده (سفارش جدید یا بازگشت موجودی بعد از رد سفارش) را رونویسی نمی‌کند.
 */
export async function PUT(req: NextRequest) {
  const guard = await requireAccess(req, 'products')
  if (guard.denied) return guard.denied
  const body = (await req.json().catch(() => null)) as { kind?: string; item?: Record<string, unknown>; stockBase?: unknown } | null
  if (!body?.item || (body.kind !== 'product' && body.kind !== 'option')) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
  try {
    const sql = await db()
    let saved: Product | BuilderOption | null = null
    if (body.kind === 'product') {
      const p = cleanProduct(body.item)
      if (!p) return NextResponse.json({ error: 'bad_item' }, { status: 400, headers })
      // data-URLها ⇒ آدرس کوتاه؛ سپس فهرست نهایی بدون تکرار/خالی/تصویر پیش‌فرض قدیمی و با سقف کل (کاور + گالری).
      // با حذف کاور، عکس بعدی کاور می‌شود؛ با حذف همهٔ عکس‌ها محصول «بدون تصویر» (image = '' و بدون gallery) ذخیره می‌شود.
      const resolvedCover = (await resolveImage(sql, p.image)) ?? ''
      const resolvedGallery = await Promise.all((p.gallery ?? []).map(async (g) => (await resolveImage(sql, g)) ?? ''))
      const { image, gallery } = splitImages(productImages({ image: resolvedCover, gallery: resolvedGallery }))
      p.image = image
      p.gallery = gallery
      const rawBase = body.stockBase
      const hasBase = typeof rawBase === 'number' && Number.isFinite(rawBase)
      if (hasBase) {
        const base = n(rawBase, 1e6)
        const rows = await sql`
          INSERT INTO products (id, data) VALUES (${p.id}, ${JSON.stringify(p)}::jsonb)
          ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data || jsonb_build_object(
            'stock', GREATEST(0, coalesce((products.data->>'stock')::int, 0) + (${p.stock}::int - ${base}::int))
          )
          RETURNING data`
        saved = (rows[0]?.data as Product | undefined) ?? p
      } else {
        await sql`INSERT INTO products (id, data) VALUES (${p.id}, ${JSON.stringify(p)}::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`
        saved = p
      }
    } else {
      const o = cleanOption(body.item)
      if (!o) return NextResponse.json({ error: 'bad_item' }, { status: 400, headers })
      o.image = await resolveImage(sql, o.image)
      await sql`INSERT INTO options (id, data) VALUES (${o.id}, ${JSON.stringify(o)}::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`
      saved = o
    }
    invalidateCatalogCache()
    void audit(guard.actor, body.kind === 'product' ? 'product_save' : 'option_save', String((saved as { id?: string } | null)?.id ?? ''), String((saved as { name?: string } | null)?.name ?? ''), req)
    return NextResponse.json({ ok: true, item: saved }, { headers })
  } catch (e) {
    console.error('[PUT /api/admin/catalog]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}

/** body: { kind, id } */
export async function DELETE(req: NextRequest) {
  const guard = await requireAccess(req, 'products')
  if (guard.denied) return guard.denied
  const body = (await req.json().catch(() => null)) as { kind?: string; id?: unknown } | null
  const target = id(body?.id)
  if (!target || (body?.kind !== 'product' && body?.kind !== 'option')) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
  try {
    const sql = await db()
    if (body.kind === 'product') await sql`DELETE FROM products WHERE id = ${target}`
    else await sql`DELETE FROM options WHERE id = ${target}`
    invalidateCatalogCache()
    void audit(guard.actor, body.kind === 'product' ? 'product_delete' : 'option_delete', target, '', req)
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[DELETE /api/admin/catalog]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
