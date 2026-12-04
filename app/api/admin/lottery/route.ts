import { randomInt } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { uid } from '@/lib/format'
import { REVEAL_SECONDS_DEFAULT } from '@/lib/lucky'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const err = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })
const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** GET: فهرست قرعه‌کشی‌ها؛ با ?entries=<id> فهرست شرکت‌کنندگان (با شمارهٔ کامل) */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'lucky')
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    const entriesOf = req.nextUrl.searchParams.get('entries')
    if (entriesOf) {
      const rows = await sql`SELECT name, phone, created_at FROM lottery_entries WHERE draw_id = ${entriesOf} ORDER BY created_at DESC LIMIT 2000`
      return NextResponse.json({ entries: rows.map((r) => ({ name: r.name, phone: r.phone, at: r.created_at })) }, { headers })
    }
    const rows = await sql`
      SELECT d.id, d.title, d.prize, d.status, d.created_at, d.drawn_at, d.reveal_at, d.winner_name, d.winner_phone,
             (SELECT count(*)::int FROM lottery_entries e WHERE e.draw_id = d.id) AS entries
      FROM lottery_draws d ORDER BY d.created_at DESC LIMIT 30`
    return NextResponse.json(
      {
        draws: rows.map((r) => ({
          id: r.id, title: r.title, prize: r.prize, status: r.status, entries: r.entries,
          createdAt: r.created_at, drawnAt: r.drawn_at, revealAt: r.reveal_at, winnerName: r.winner_name, winnerPhone: r.winner_phone,
        })),
      },
      { headers },
    )
  } catch (e) {
    console.error('[GET /api/admin/lottery]', e)
    return err('server_error', 500)
  }
}

/** POST: { action: 'create' | 'draw' | 'cancel' | 'delete', ... } */
export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'lucky')
  if (guard.denied) return guard.denied
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return err('bad_request')
  try {
    const sql = await db()
    const id = typeof body.id === 'string' && /^[\w-]{1,64}$/.test(body.id) ? body.id : null
    switch (body.action) {
      case 'create': {
        const title = s(body.title, 80)
        const prize = s(body.prize, 120)
        if (!title || !prize) return err('عنوان و جایزه را وارد کنید.')
        const newId = uid('d_')
        await sql`INSERT INTO lottery_draws (id, title, prize) VALUES (${newId}, ${title}, ${prize})`
        return NextResponse.json({ ok: true, id: newId }, { headers })
      }
      case 'draw': {
        if (!id) return err('bad_request')
        const reveal = Math.min(60, Math.max(3, Math.floor(Number(body.revealSeconds) || REVEAL_SECONDS_DEFAULT)))
        const entries = await sql`SELECT phone, name FROM lottery_entries WHERE draw_id = ${id} ORDER BY phone`
        if (entries.length === 0) return err('هنوز کسی در این قرعه‌کشی شرکت نکرده است.')
        // انتخاب یکنواخت با crypto (نه Math.random)
        const w = entries[randomInt(entries.length)]
        const upd = await sql`
          UPDATE lottery_draws
          SET status = 'drawn', drawn_at = now(), reveal_at = now() + (${reveal}::int * interval '1 second'),
              winner_phone = ${w.phone as string}, winner_name = ${w.name as string}
          WHERE id = ${id} AND status = 'open' RETURNING reveal_at`
        if (upd.length === 0) return err('این قرعه‌کشی قبلاً انجام یا لغو شده است.', 409)
        return NextResponse.json({ ok: true, revealAt: upd[0].reveal_at, winner: { name: w.name, phone: w.phone } }, { headers })
      }
      case 'cancel': {
        if (!id) return err('bad_request')
        await sql`UPDATE lottery_draws SET status = 'cancelled' WHERE id = ${id} AND status = 'open'`
        return NextResponse.json({ ok: true }, { headers })
      }
      case 'delete': {
        if (!id) return err('bad_request')
        await sql.transaction([sql`DELETE FROM lottery_entries WHERE draw_id = ${id}`, sql`DELETE FROM lottery_draws WHERE id = ${id}`])
        return NextResponse.json({ ok: true }, { headers })
      }
      default:
        return err('bad_request')
    }
  } catch (e) {
    console.error('[POST /api/admin/lottery]', e)
    return err('server_error', 500)
  }
}
