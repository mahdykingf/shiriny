import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { readJson } from '@/lib/http'
import { MESSAGE_MAX, type AdminTicketRow } from '@/lib/support'
import { adminMessagesSince, cleanBody, ownAgentId } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

type T = {
  id: string
  code: string
  channel: 'chat' | 'ticket'
  status: 'open' | 'answered' | 'closed'
  subject: string
  category: string
  name: string
  phone: string
  order_code: string | null
  assigned_agent: string | null
  created_at: string
  updated_at: string
}

const getTicket = async (sql: Awaited<ReturnType<typeof db>>, id: string) =>
  ((await sql`SELECT id, code, channel, status, subject, category, name, phone, order_code, assigned_agent, created_at, updated_at FROM support_tickets WHERE id = ${id} LIMIT 1`) as T[])[0]

const toRow = (t: T, assigned?: string): Omit<AdminTicketRow, 'lastSender' | 'lastBody'> => ({
  id: t.id,
  code: t.code,
  channel: t.channel,
  status: t.status,
  subject: t.subject,
  category: t.category,
  name: t.name,
  phone: t.phone,
  orderCode: t.order_code ?? undefined,
  assignedAgent: assigned,
  createdAt: new Date(t.created_at).toISOString(),
  updatedAt: new Date(t.updated_at).toISOString(),
})

/** GET ?since=<آخرین id پیام> ⇒ تیکت + پیام‌های جدیدتر (برای نظرسنجی سبک گفتگوی زنده) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAccess(req, 'support')
  if (guard.denied) return guard.denied
  try {
    const { id } = await params
    const sql = await db()
    const t = await getTicket(sql, id)
    if (!t) return fail('not_found', 404)
    const since = Math.max(0, Math.floor(Number(req.nextUrl.searchParams.get('since')) || 0))
    const actor = guard.actor
    const mine = await ownAgentId(sql, actor)
    const myName = mine ? ((await sql`SELECT name FROM support_agents WHERE id = ${mine} LIMIT 1`) as { name: string }[])[0]?.name : undefined
    const assigned = t.assigned_agent ? (actor.owner || t.assigned_agent === myName ? t.assigned_agent : 'کارشناس دیگر') : undefined
    return NextResponse.json({ ticket: toRow(t, assigned), messages: await adminMessagesSince(sql, id, since, mine, actor.owner) }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/support/[id]]', e)
    return fail('server_error', 500)
  }
}

/** POST { action: 'reply', agentId, body } | { action: 'close' | 'reopen' } */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAccess(req, 'support')
  if (guard.denied) return guard.denied
  try {
    const { id } = await params
    const b = (await readJson(req, 6_000)) as { action?: string; agentId?: unknown; body?: unknown } | null
    if (!b) return fail('bad_request')
    const sql = await db()
    const t = await getTicket(sql, id)
    if (!t) return fail('not_found', 404)

    if (b.action === 'close') {
      await sql`UPDATE support_tickets SET status = 'closed', updated_at = now() WHERE id = ${id}`
      await sql`INSERT INTO support_messages (ticket_id, sender, body) VALUES (${id}, 'system', 'این گفتگو توسط پشتیبانی بسته شد. هر زمان پیام جدیدی بفرستید دوباره باز می‌شود.')`
      return NextResponse.json({ ok: true }, { headers })
    }
    if (b.action === 'reopen') {
      await sql`UPDATE support_tickets SET status = 'open', updated_at = now() WHERE id = ${id}`
      return NextResponse.json({ ok: true }, { headers })
    }
    if (b.action === 'reply') {
      const text = cleanBody(b.body, MESSAGE_MAX)
      if (!text) return fail('پیام خالی است.')
      // همکار فقط با کارشناسِ خودش پاسخ می‌دهد (agentId ارسالی نادیده گرفته می‌شود)؛ مالک می‌تواند با هر کارشناسی پاسخ دهد
      const wantedId = guard.actor.owner ? String(b.agentId ?? '') : (await ownAgentId(sql, guard.actor)) ?? ''
      const agents = (await sql`SELECT id, name FROM support_agents WHERE id = ${wantedId} LIMIT 1`) as { id: string; name: string }[]
      const agent = agents[0]
      if (!agent) return fail('ابتدا در تب پشتیبانی مشخص کنید «شما کدام کارشناس هستید».')
      await sql`INSERT INTO support_messages (ticket_id, sender, agent_id, agent_name, body) VALUES (${id}, 'agent', ${agent.id}, ${agent.name}, ${text})`
      await sql`UPDATE support_tickets SET status = 'answered', assigned_agent = COALESCE(assigned_agent, ${agent.name}), updated_at = now() WHERE id = ${id}`
      return NextResponse.json({ ok: true }, { headers })
    }
    return fail('bad_request')
  } catch (e) {
    console.error('[POST /api/admin/support/[id]]', e)
    return fail('server_error', 500)
  }
}
