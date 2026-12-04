import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { CLIENT_EVENTS, type ClientEvent } from '@/lib/analytics-types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const ID_RE = /^[\w-]{8,64}$/
const PRODUCT_RE = /^[\w-]{1,64}$/
const MAX_EVENTS = 20
const MAX_BODY = 6_000

/** فقط مسیر داخلی بدون query/hash؛ هر چیز دیگر حذف می‌شود (جلوگیری از ذخیرهٔ توکن/اطلاعات شخصی در URL). */
function cleanPath(v: unknown) {
  if (typeof v !== 'string') return null
  const p = v.split(/[?#]/)[0].slice(0, 120)
  return /^\/[\w\-./]*$/.test(p) ? p : null
}

/**
 * ثبت رخدادهای رفتار کاربر (ناشناس). لایه‌های دفاعی:
 *  سقف حجم بدنه ← محدودیت نرخ در دیتابیس ← فهرست سفید رخدادها ← قالب شناسه‌ها ← قیمت از دیتابیس (نه از کلاینت).
 * order_placed هرگز از اینجا پذیرفته نمی‌شود؛ فقط سرور هنگام ثبت واقعی سفارش آن را می‌نویسد، پس نرخ تبدیل را نمی‌شود جعل کرد.
 * پاسخ همیشه 204/4xx بدون بدنه است تا کلاینت (sendBeacon) چیزی منتظر نماند.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await readJson(req, MAX_BODY)) as { v?: unknown; s?: unknown; events?: unknown } | null
    if (!body || typeof body.v !== 'string' || typeof body.s !== 'string' || !ID_RE.test(body.v) || !ID_RE.test(body.s) || !Array.isArray(body.events)) {
      return new NextResponse(null, { status: 400, headers })
    }
    if (await limited('events', clientIp(req), 240, 600)) return new NextResponse(null, { status: 429, headers })

    const allowed = new Set<string>(CLIENT_EVENTS)
    const events = (body.events as Partial<ClientEvent>[])
      .slice(0, MAX_EVENTS)
      .filter((x) => x && typeof x.e === 'string' && allowed.has(x.e))
      .map((x) => ({
        event: x.e as string,
        productId: typeof x.p === 'string' && PRODUCT_RE.test(x.p) ? x.p : null,
        qty: Number.isInteger(x.q) && (x.q as number) >= 1 && (x.q as number) <= 99 ? (x.q as number) : null,
        path: cleanPath(x.path),
      }))
    if (events.length === 0) return new NextResponse(null, { status: 204, headers })

    const sql = await db()
    const ids = [...new Set(events.flatMap((e) => (e.productId ? [e.productId] : [])))]
    const prices = new Map<string, number>()
    if (ids.length > 0) {
      const rows = await sql`SELECT id, (data->>'price')::float8 AS price FROM products WHERE id = ANY(${ids})`
      for (const r of rows) prices.set(String(r.id), Number(r.price))
    }

    const rows = events.flatMap((e) => {
      // افزودن/حذف سبد: محصولِ ناموجود در دیتابیس نادیده گرفته می‌شود؛ مبلغ = قیمت دیتابیس × تعداد (حذف ⇒ منفی)
      let value = 0
      if (e.event === 'add_to_cart' || e.event === 'remove_from_cart') {
        const price = e.productId ? prices.get(e.productId) : undefined
        if (price === undefined || !e.qty) return []
        value = Math.round(price * e.qty) * (e.event === 'remove_from_cart' ? -1 : 1)
      }
      if (e.event === 'product_view' && (!e.productId || !prices.has(e.productId))) return []
      return [{ event: e.event, product_id: e.productId, qty: e.qty, value, path: e.path }]
    })
    if (rows.length > 0) {
      await sql`
        INSERT INTO analytics_events (visitor_id, session_id, event, product_id, qty, value, path)
        SELECT ${body.v}, ${body.s}, x.event, x.product_id, x.qty, x.value, x.path
        FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(event text, product_id text, qty int, value bigint, path text)`
    }
    // نگهداری: رخدادهای قدیمی‌تر از ۴۰۰ روز گاه‌به‌گاه پاک می‌شوند
    if (Math.random() < 0.01) await sql`DELETE FROM analytics_events WHERE at < now() - interval '400 days'`
    return new NextResponse(null, { status: 204, headers })
  } catch (e) {
    console.error('[POST /api/events]', e)
    return new NextResponse(null, { status: 500, headers })
  }
}
