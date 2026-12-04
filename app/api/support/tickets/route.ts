import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { normalizeTrackingCode } from '@/lib/codes'
import { CATEGORY_LABEL, MESSAGE_MAX, SUBJECT_MAX } from '@/lib/support'
import { cleanBody, cleanLine, cleanPhone, hashToken, isMobile, newTicketCode, newTicketId, newToken, onlineCount } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/**
 * ساخت تیکت یا شروع گفتگوی زنده.
 * body: { channel: 'chat'|'ticket', name, phone, category, subject?, message, orderCode? }
 * پاسخ: { id, code, token } — token فقط همین‌جا داده می‌شود (در دیتابیس هش آن نگهداری می‌شود).
 * گفتگوی زنده وقتی هیچ کارشناسی آنلاین نیست رد می‌شود (409 no_agents_online) تا کاربر تیکت ثبت کند.
 */
export async function POST(req: NextRequest) {
  try {
    if (await limited('support_new', clientIp(req), 6, 600)) return fail('rate_limited', 429)
    const b = (await readJson(req, 8_000)) as Record<string, unknown> | null
    if (!b) return fail('درخواست نامعتبر است.')

    const channel = b.channel === 'chat' ? 'chat' : 'ticket'
    const name = cleanLine(b.name, 60)
    const phone = cleanPhone(b.phone)
    const message = cleanBody(b.message, MESSAGE_MAX)
    const category = typeof b.category === 'string' && b.category in CATEGORY_LABEL ? b.category : 'other'
    const subject = cleanLine(b.subject, SUBJECT_MAX) || CATEGORY_LABEL[category]
    const orderCode = typeof b.orderCode === 'string' && b.orderCode.trim() ? normalizeTrackingCode(b.orderCode) : null
    if (name.length < 2) return fail('نام را وارد کنید.')
    if (!isMobile(phone)) return fail('شمارهٔ موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹).')
    if (message.length < 3) return fail('پیام خیلی کوتاه است.')
    if (typeof b.orderCode === 'string' && b.orderCode.trim() && !orderCode) return fail('کد پیگیری سفارش معتبر نیست.')

    const sql = await db()
    if (channel === 'chat' && (await onlineCount(sql)) === 0) return fail('no_agents_online', 409)

    const id = newTicketId()
    const code = newTicketCode()
    const token = newToken()
    await sql`
      INSERT INTO support_tickets (id, code, channel, name, phone, subject, category, order_code, token_hash)
      VALUES (${id}, ${code}, ${channel}, ${name}, ${phone}, ${subject}, ${category}, ${orderCode}, ${hashToken(token)})`
    await sql`INSERT INTO support_messages (ticket_id, sender, body) VALUES (${id}, 'customer', ${message})`
    if (channel === 'chat') {
      await sql`INSERT INTO support_messages (ticket_id, sender, body) VALUES (${id}, 'system', ${'سلام ' + name + ' عزیز! درخواست شما ثبت شد؛ یکی از کارشناسان آنلاین به‌زودی پاسخ می‌دهد.'})`
    }
    return NextResponse.json({ id, code, token }, { headers })
  } catch (e) {
    console.error('[POST /api/support/tickets]', e)
    return fail('server_error', 500)
  }
}
