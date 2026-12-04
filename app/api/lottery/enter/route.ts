import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { crossSite, readJson } from '@/lib/http'
import { sessionMatches } from '@/lib/customer-session'
import { cleanPhone, getRegistered, isMobile } from '@/lib/customers-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const err = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/** شرکت در قرعه‌کشی باز. body: { drawId, phone } — فقط کاربران ثبت‌نام‌شده؛ هر شماره یک‌بار. */
export async function POST(req: NextRequest) {
  try {
    if (crossSite(req)) return err('bad_origin', 403)
    if (await limited('lottery-enter', clientIp(req), 30, 600)) return err('تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید.', 429)
    const body = (await readJson(req, 2_000)) as { drawId?: unknown; phone?: unknown } | null
    const phone = cleanPhone(body?.phone)
    const drawId = typeof body?.drawId === 'string' && /^[\w-]{1,64}$/.test(body.drawId) ? body.drawId : null
    if (!drawId || !isMobile(phone)) return err('درخواست نامعتبر است.')
    if (!(await sessionMatches(req, phone))) return err('برای شرکت در قرعه‌کشی ابتدا وارد حساب خود شوید.', 401)
    const sql = await db()
    const user = await getRegistered(sql, phone)
    if (!user) return err('برای شرکت در قرعه‌کشی ابتدا ثبت‌نام کنید.', 403)
    const ins = await sql`
      INSERT INTO lottery_entries (draw_id, phone, name)
      SELECT ${drawId}, ${phone}, ${user.name} WHERE EXISTS (SELECT 1 FROM lottery_draws WHERE id = ${drawId} AND status = 'open')
      ON CONFLICT DO NOTHING RETURNING phone`
    if (ins.length === 0) {
      const open = await sql`SELECT 1 FROM lottery_draws WHERE id = ${drawId} AND status = 'open'`
      if (open.length === 0) return err('ثبت‌نام این قرعه‌کشی بسته شده است.', 409)
      return NextResponse.json({ ok: true, already: true }, { headers })
    }
    return NextResponse.json({ ok: true, already: false }, { headers })
  } catch (e) {
    console.error('[POST /api/lottery/enter]', e)
    return err('خطای سرور؛ دوباره تلاش کنید.', 500)
  }
}
