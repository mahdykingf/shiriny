import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { db } from './db'
import { cleanPhone, hashToken, isMobile } from './support-core'

export { cleanBody, cleanLine, cleanPhone, hashToken, isMobile, newTicketCode, newTicketId, newToken } from './support-core'
import { AGENT_ONLINE_WINDOW_SEC, normalizeTicketCode, type AdminAgent, type AgentState, type PublicAgent, type SupportMessage, type TicketSummary } from './support'

type Sql = Awaited<ReturnType<typeof db>>

type AgentRow = { id: string; name: string; title: string; color: string; state: AgentState; last_seen: string | null }

/**
 * وضعیت واقعی: اگر علامت حضور قدیمی باشد (پنل بسته شده)، آفلاین است حتی اگر ذخیره‌شده «آنلاین» باشد.
 * onlyId: فقط همان کارشناس (برای همکاری که فقط پروفایل خودش را می‌بیند).
 */
export async function listAgents(sql: Sql, onlyId?: string): Promise<AdminAgent[]> {
  const rows = (await sql`
    SELECT id, name, title, color, last_seen,
      CASE WHEN status = 'offline' OR last_seen IS NULL OR last_seen < now() - (${AGENT_ONLINE_WINDOW_SEC}::int * interval '1 second') THEN 'offline' ELSE status END AS state
    FROM support_agents
    WHERE (${onlyId ?? null}::text IS NULL OR id = ${onlyId ?? null}::text)
    ORDER BY created_at`) as AgentRow[]
  return rows.map((r) => ({ id: r.id, name: r.name, title: r.title, color: r.color, state: r.state, lastSeen: r.last_seen }))
}

/** هویت همکار پنل برای بخش پشتیبانی (از requireAccess). */
export type SupportActor = { username: string; name: string; owner: boolean; role: string }

/**
 * کارشناس پشتیبانیِ متصل به حساب همکار (برای مالک وجود ندارد). اگر هنوز ساخته نشده باشد، همین‌جا با نام نمایشی حساب ساخته می‌شود.
 * هر همکار حداکثر یک کارشناس دارد (ایندکس یکتا روی staff_username) و فقط همان را می‌تواند ببیند، ویرایش کند و با آن پاسخ دهد.
 */
export async function ownAgentId(sql: Sql, actor: SupportActor): Promise<string | null> {
  if (actor.owner) return null
  const find = async () =>
    ((await sql`SELECT id FROM support_agents WHERE staff_username = ${actor.username} LIMIT 1`) as { id: string }[])[0]?.id ?? null
  const existing = await find()
  if (existing) return existing
  const id = 'a_' + randomBytes(6).toString('hex')
  const name = (actor.name || actor.username).replace(/\s+/g, ' ').trim().slice(0, 40) || actor.username
  await sql`
    INSERT INTO support_agents (id, name, title, staff_username)
    VALUES (${id}, ${name}, ${actor.role.slice(0, 40)}, ${actor.username})
    ON CONFLICT (staff_username) WHERE staff_username IS NOT NULL DO NOTHING`
  return find()
}

/** فهرست کارشناسانِ قابل‌مشاهده برای این همکار: مالک همه، همکار فقط خودش. */
export async function listAgentsFor(sql: Sql, actor: SupportActor): Promise<AdminAgent[]> {
  if (actor.owner) return listAgents(sql)
  const mine = await ownAgentId(sql, actor)
  return mine ? listAgents(sql, mine) : []
}

type AdminMsgRow = MsgRow & { agent_id: string | null }
/** پیام‌های گفتگو برای پنل مدیر؛ نام کارشناسانِ دیگر برای همکار غیرمالک پنهان می‌شود. */
export async function adminMessagesSince(sql: Sql, ticketId: string, since: number, viewerAgentId: string | null, owner: boolean): Promise<SupportMessage[]> {
  const rows = (await sql`
    SELECT id, sender, agent_id, agent_name, body, created_at FROM support_messages
    WHERE ticket_id = ${ticketId} AND id > ${since}::bigint ORDER BY id LIMIT 200`) as AdminMsgRow[]
  return rows.map((r) => ({
    id: Number(r.id),
    sender: r.sender,
    agentName: r.sender !== 'agent' ? undefined : owner || (viewerAgentId && r.agent_id === viewerAgentId) ? (r.agent_name ?? undefined) : 'کارشناس پشتیبانی',
    body: r.body,
    at: new Date(r.created_at).toISOString(),
  }))
}

export const toPublicAgents = (agents: AdminAgent[]): PublicAgent[] => agents.map(({ name, title, color, state }) => ({ name, title, color, state }))

export async function onlineCount(sql: Sql) {
  const r = (await sql`
    SELECT count(*)::int AS n FROM support_agents
    WHERE status = 'online' AND last_seen > now() - (${AGENT_ONLINE_WINDOW_SEC}::int * interval '1 second')`) as { n: number }[]
  return r[0]?.n ?? 0
}

type TicketRow = {
  id: string
  code: string
  channel: 'chat' | 'ticket'
  status: 'open' | 'answered' | 'closed'
  subject: string
  category: string
  phone: string
  token_hash: string
}

export type CustomerAuth = { token?: unknown; code?: unknown; phone?: unknown }

/** مشتری با «توکن» (دستگاهی که تیکت را ساخته) یا «کد تیکت + موبایل» دسترسی دارد. در هر شکستی null. */
export async function authTicket(sql: Sql, id: string, auth: CustomerAuth): Promise<TicketRow | null> {
  const rows = (await sql`SELECT id, code, channel, status, subject, category, phone, token_hash FROM support_tickets WHERE id = ${id} LIMIT 1`) as TicketRow[]
  const t = rows[0]
  if (!t) return null
  if (typeof auth.token === 'string' && auth.token.length >= 20 && auth.token.length <= 64) {
    const a = Buffer.from(hashToken(auth.token))
    const b = Buffer.from(t.token_hash)
    if (a.length === b.length && timingSafeEqual(a, b)) return t
  }
  const code = normalizeTicketCode(String(auth.code ?? ''))
  const phone = cleanPhone(auth.phone)
  if (code && isMobile(phone) && code === t.code && phone === t.phone) return t
  return null
}

export const summary = (t: TicketRow): TicketSummary => ({ id: t.id, code: t.code, channel: t.channel, status: t.status, subject: t.subject, category: t.category })

type MsgRow = { id: string | number; sender: 'customer' | 'agent' | 'system'; agent_name: string | null; body: string; created_at: string }

export async function messagesSince(sql: Sql, ticketId: string, since: number): Promise<SupportMessage[]> {
  const rows = (await sql`
    SELECT id, sender, agent_name, body, created_at FROM support_messages
    WHERE ticket_id = ${ticketId} AND id > ${since}::bigint ORDER BY id LIMIT 200`) as MsgRow[]
  return rows.map((r) => ({ id: Number(r.id), sender: r.sender, agentName: r.agent_name ?? undefined, body: r.body, at: new Date(r.created_at).toISOString() }))
}
