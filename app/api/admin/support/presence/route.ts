import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { readJson } from '@/lib/http'
import { ownAgentId } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/**
 * علامت حضور کارشناس؛ پنل مدیر تا وقتی تب پشتیبانی باز و کارشناس «آنلاین/مشغول» است هر ۳۰ ثانیه می‌فرستد.
 * POST { agentId, status: 'online'|'away'|'offline' }
 */
export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'support')
  if (guard.denied) return guard.denied
  try {
    const b = (await readJson(req, 500)) as { agentId?: unknown; status?: unknown } | null
    const status = b?.status === 'online' || b?.status === 'away' || b?.status === 'offline' ? b.status : null
    if (!status || typeof b?.agentId !== 'string') return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
    const sql = await db()
    // همکار فقط حضور کارشناسِ خودش را می‌تواند تغییر دهد
    if (!guard.actor.owner && (await ownAgentId(sql, guard.actor)) !== b.agentId) return NextResponse.json({ error: 'forbidden' }, { status: 403, headers })
    const r = await sql`UPDATE support_agents SET status = ${status}, last_seen = now() WHERE id = ${b.agentId} RETURNING id`
    if (r.length === 0) return NextResponse.json({ error: 'not_found' }, { status: 404, headers })
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[POST /api/admin/support/presence]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
