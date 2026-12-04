import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { listAgentsFor } from '@/lib/support-server'
import type { AdminTicketRow } from '@/lib/support'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

type Row = {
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
  last_sender: 'customer' | 'agent' | 'system' | null
  last_body: string | null
}

/**
 * GET /api/admin/support?status=open|answered|closed|all&q=متن
 * فهرست تیکت‌ها/گفتگوها (جدیدترین فعالیت اول) + کارشناسان با وضعیت حضور + شمارنده‌ها.
 * مالک همهٔ کارشناسان را می‌بیند؛ همکار فقط کارشناسِ خودش را و نام کارشناسانِ دیگر در تیکت‌ها پنهان است.
 */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'support')
  if (guard.denied) return guard.denied
  try {
    const url = req.nextUrl.searchParams
    const st = url.get('status')
    const status = st === 'open' || st === 'answered' || st === 'closed' ? st : 'all'
    const q = (url.get('q') ?? '').trim().slice(0, 60)
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`
    const sql = await db()
    const actor = guard.actor
    const agents = await listAgentsFor(sql, actor)

    const rows = (await sql`
      SELECT t.id, t.code, t.channel, t.status, t.subject, t.category, t.name, t.phone, t.order_code, t.assigned_agent, t.created_at, t.updated_at,
             m.sender AS last_sender, m.body AS last_body
      FROM support_tickets t
      LEFT JOIN LATERAL (SELECT sender, body FROM support_messages WHERE ticket_id = t.id ORDER BY id DESC LIMIT 1) m ON true
      WHERE (${status} = 'all' OR t.status = ${status})
        AND (${q} = '' OR t.name ILIKE ${like} OR t.phone LIKE ${like} OR t.code ILIKE ${like} OR t.subject ILIKE ${like})
      ORDER BY (t.status = 'open') DESC, t.updated_at DESC
      LIMIT 100`) as Row[]

    const counts = (await sql`SELECT status, count(*)::int AS n FROM support_tickets GROUP BY status`) as { status: string; n: number }[]
    const stats = { open: 0, answered: 0, closed: 0 }
    for (const c of counts) if (c.status in stats) stats[c.status as keyof typeof stats] = c.n

    const tickets: AdminTicketRow[] = rows.map((r) => ({
      id: r.id,
      code: r.code,
      channel: r.channel,
      status: r.status,
      subject: r.subject,
      category: r.category,
      name: r.name,
      phone: r.phone,
      orderCode: r.order_code ?? undefined,
      assignedAgent: r.assigned_agent ? (actor.owner || r.assigned_agent === agents[0]?.name ? r.assigned_agent : 'کارشناس دیگر') : undefined,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      lastSender: r.last_sender ?? 'customer',
      lastBody: (r.last_body ?? '').slice(0, 140),
    }))
    return NextResponse.json({ tickets, agents, stats }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/support]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
