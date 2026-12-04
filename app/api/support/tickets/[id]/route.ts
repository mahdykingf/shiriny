import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { MAX_MESSAGES_PER_TICKET, MESSAGE_MAX } from '@/lib/support'
import { authTicket, cleanBody, messagesSince, onlineCount, summary } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/**
 * دسترسی مشتری به یک تیکت (POST تا توکن/موبایل در URL و لاگ‌ها نیاید).
 * body: { auth: { token } | { code, phone }, action: 'poll' | 'send', since?: number, body?: string }
 *  - poll: پیام‌های جدیدتر از since + وضعیت تیکت + تعداد کارشناسان آنلاین
 *  - send: ثبت پیام مشتری (تیکت بسته‌شده دوباره باز می‌شود)
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const ip = clientIp(req)
    const b = (await readJson(req, 6_000)) as { auth?: Record<string, unknown>; action?: string; since?: unknown; body?: unknown } | null
    if (!b || typeof b.auth !== 'object' || b.auth === null) return fail('bad_request')
    // poll هر ۵ ثانیه ⇒ ~۱۲۰ در ۱۰ دقیقه؛ سقف سخاوتمندانه ولی محدود
    if (await limited('support_poll', ip, 400, 600)) return fail('rate_limited', 429)

    const sql = await db()
    const t = await authTicket(sql, id, b.auth)
    if (!t) return fail('not_found', 404)

    if (b.action === 'send') {
      if (await limited('support_msg', `${ip}:${id}`, 40, 600)) return fail('rate_limited', 429)
      const text = cleanBody(b.body, MESSAGE_MAX)
      if (!text) return fail('پیام خالی است.')
      const cnt = (await sql`SELECT count(*)::int AS n FROM support_messages WHERE ticket_id = ${id}`) as { n: number }[]
      if ((cnt[0]?.n ?? 0) >= MAX_MESSAGES_PER_TICKET) return fail('تعداد پیام‌های این گفتگو به سقف رسیده است؛ تیکت جدید ثبت کنید.', 409)
      await sql`INSERT INTO support_messages (ticket_id, sender, body) VALUES (${id}, 'customer', ${text})`
      await sql`UPDATE support_tickets SET status = 'open', updated_at = now() WHERE id = ${id}`
      t.status = 'open'
    }

    const since = Math.max(0, Math.floor(Number(b.since) || 0))
    const messages = await messagesSince(sql, id, since)
    return NextResponse.json({ ticket: summary(t), messages, online: await onlineCount(sql) }, { headers })
  } catch (e) {
    console.error('[POST /api/support/tickets/[id]]', e)
    return fail('server_error', 500)
  }
}
