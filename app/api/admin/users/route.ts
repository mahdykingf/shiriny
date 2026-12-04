import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { cleanPhone, isMobile } from '@/lib/customers-server'
import { csvCell } from '@/lib/csv'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const PAGE = 50

type Row = {
  phone: string
  name: string
  registered: boolean
  terms_accepted_at: string | null
  sms_consent: boolean
  sms_consent_at: string | null
  source: string
  created_at: string
  last_seen_at: string
}

/**
 * GET /api/admin/users?filter=registered|sms|all&q=متن&before=ISO
 *  - فهرست کاربران با تعداد و جمع خرید (به تومان، بدون سفارش‌های ردشده)
 *  - ?format=csv ⇒ خروجی CSV (مثلاً filter=sms برای فهرست دریافت‌کنندگان پیامک تبلیغاتی)
 */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'users')
  if (guard.denied) return guard.denied
  try {
    const url = req.nextUrl.searchParams
    const filter = url.get('filter') === 'sms' ? 'sms' : url.get('filter') === 'all' ? 'all' : 'registered'
    const q = (url.get('q') ?? '').trim().slice(0, 60)
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`
    const before = url.get('before')
    const beforeOk = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null
    const csv = url.get('format') === 'csv'
    const sql = await db()

    const rows = (await sql`
      SELECT phone, name, registered, terms_accepted_at, sms_consent, sms_consent_at, source, created_at, last_seen_at
      FROM customers
      WHERE (${filter} = 'all' OR (${filter} = 'registered' AND registered) OR (${filter} = 'sms' AND sms_consent))
        AND (${q} = '' OR name ILIKE ${like} OR phone LIKE ${like})
        AND (${csv}::boolean OR ${beforeOk}::timestamptz IS NULL OR created_at < ${beforeOk}::timestamptz)
      ORDER BY created_at DESC
      LIMIT ${csv ? 20000 : PAGE + 1}`) as Row[]

    if (csv) {
      void audit(guard.actor, 'users_export', filter, `${rows.length} ردیف`, req)
      const lines = ['name,phone,registered,sms_consent,sms_consent_at,terms_accepted_at,created_at']
      for (const r of rows) lines.push([csvCell(r.name), r.phone, r.registered ? 'yes' : 'no', r.sms_consent ? 'yes' : 'no', r.sms_consent_at ?? '', r.terms_accepted_at ?? '', r.created_at].join(','))
      return new NextResponse('\uFEFF' + lines.join('\r\n'), {
        headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="customers-${filter}.csv"` },
      })
    }

    const page = rows.slice(0, PAGE)
    const phones = page.map((r) => r.phone)
    const agg = phones.length
      ? await sql`
          SELECT phone, count(*)::int AS orders,
                 coalesce(sum((data->>'total')::bigint) FILTER (WHERE status <> 'rejected'), 0)::bigint AS spent
          FROM orders WHERE phone = ANY(${phones}::text[]) GROUP BY phone`
      : []
    const byPhone = new Map(agg.map((a) => [a.phone as string, { orders: a.orders as number, spent: Number(a.spent) }]))
    const stats = (await sql`
      SELECT count(*) FILTER (WHERE registered)::int AS registered,
             count(*) FILTER (WHERE sms_consent)::int AS sms,
             count(*)::int AS total,
             count(*) FILTER (WHERE registered AND created_at > now() - interval '7 days')::int AS week
      FROM customers`)[0]
    return NextResponse.json(
      {
        users: page.map((r) => ({
          phone: r.phone,
          name: r.name,
          registered: r.registered,
          termsAcceptedAt: r.terms_accepted_at,
          smsConsent: r.sms_consent,
          smsConsentAt: r.sms_consent_at,
          source: r.source,
          createdAt: r.created_at,
          lastSeenAt: r.last_seen_at,
          orders: byPhone.get(r.phone)?.orders ?? 0,
          spent: byPhone.get(r.phone)?.spent ?? 0,
        })),
        hasMore: rows.length > PAGE,
        stats,
      },
      { headers },
    )
  } catch (e) {
    console.error('[GET /api/admin/users]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}

/** حذف مشتری (درخواست حذف اطلاعات): ردیف مشتری و شرکت‌های او در قرعه‌کشی؛ سفارش‌ها برای حسابداری می‌مانند. */
export async function DELETE(req: NextRequest) {
  const guard = await requireAccess(req, 'users')
  if (guard.denied) return guard.denied
  const body = (await req.json().catch(() => null)) as { phone?: unknown } | null
  const phone = cleanPhone(body?.phone)
  if (!isMobile(phone)) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
  try {
    const sql = await db()
    await sql.transaction([sql`DELETE FROM lottery_entries WHERE phone = ${phone}`, sql`DELETE FROM customers WHERE phone = ${phone}`])
    void audit(guard.actor, 'user_delete', phone, '', req)
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[DELETE /api/admin/users]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
