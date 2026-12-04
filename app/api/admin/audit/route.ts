import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/** فقط مالک: GET ?actor=نام&before=شناسه → ۱۰۰ فعالیت اخیر (جدیدترین اول) */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const actor = (req.nextUrl.searchParams.get('actor') ?? '').trim().slice(0, 64)
    const before = Number(req.nextUrl.searchParams.get('before'))
    const beforeId = Number.isFinite(before) && before > 0 ? Math.floor(before) : null
    const sql = await db()
    const rows = await sql`
      SELECT id, at, actor, actor_kind, action, target, detail, ip FROM audit_log
      WHERE (${actor} = '' OR actor = ${actor}) AND (${beforeId}::bigint IS NULL OR id < ${beforeId}::bigint)
      ORDER BY id DESC LIMIT 101`
    const page = rows.slice(0, 100).map((r) => ({
      id: Number(r.id),
      at: new Date(r.at as string).toISOString(),
      actor: String(r.actor),
      kind: String(r.actor_kind),
      action: String(r.action),
      target: String(r.target),
      detail: String(r.detail),
      ip: String(r.ip),
    }))
    return NextResponse.json({ log: page, hasMore: rows.length > 100 }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/audit]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
