import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { backfillHandoverCodes } from '@/lib/orders-server'
import type { Order } from '@/lib/types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store, max-age=0' }
const LIMIT = 300 // صفحهٔ اول (پایش سبک با sig فقط روی همین صفحه)
const PAGE = 100 // هر بار «قدیمی‌تر»

/**
 * GET            → فهرست سفارش‌ها + sig
 * GET ?before=ISO → صفحهٔ بعدی: ۱۰۰ سفارش قدیمی‌تر از before + hasMore
 * GET ?head=1    → فقط { n, sig } (چند بایت)؛ پنل با آن تغییرات را تشخیص می‌دهد و فقط در صورت تغییر فهرست کامل را می‌گیرد
 */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'orders')
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    await backfillHandoverCodes(sql).catch((e) => console.warn('[admin orders] handover backfill failed', e))
    const before = req.nextUrl.searchParams.get('before')
    if (before) {
      const t = new Date(before)
      if (Number.isNaN(t.getTime())) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
      const page = await sql`SELECT data FROM orders WHERE created_at < ${t.toISOString()}::timestamptz ORDER BY created_at DESC LIMIT ${PAGE + 1}`
      return NextResponse.json({ orders: page.slice(0, PAGE).map((r) => r.data as Order), hasMore: page.length > PAGE }, { headers })
    }
    const head = await sql`
      SELECT count(*)::int AS n,
             coalesce(md5(string_agg(id || status || coalesce(data->>'remaining', '') || coalesce(data->>'total', '') || coalesce(data->'settlement'->>'at', '') || coalesce(data->>'handoverCode', ''), ',' ORDER BY id)), '') AS sig
      FROM (SELECT id, status, data FROM orders ORDER BY created_at DESC LIMIT ${LIMIT}) t`
    const total = await sql`SELECT count(*)::int AS n FROM orders`
    const meta = { n: head[0].n as number, sig: head[0].sig as string, hasMore: (total[0].n as number) > LIMIT }
    if (req.nextUrl.searchParams.get('head') === '1') return NextResponse.json(meta, { headers })
    const rows = await sql`SELECT data FROM orders ORDER BY created_at DESC LIMIT ${LIMIT}`
    return NextResponse.json({ orders: rows.map((r) => r.data as Order), ...meta, serverTime: new Date().toISOString() }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/orders]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
