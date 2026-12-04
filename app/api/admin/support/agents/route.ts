import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { readJson } from '@/lib/http'
import { cleanLine, ownAgentId } from '@/lib/support-server'
import { randomBytes } from 'node:crypto'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })
const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * PUT { id?, name, title?, color? } ⇒ ساخت یا ویرایش کارشناس.
 * مالک: هر کارشناسی را بسازد/ویرایش کند. همکار: فقط پروفایل کارشناسِ خودش (id ارسالی نادیده گرفته می‌شود و ساخت کارشناس دیگر ممکن نیست).
 */
export async function PUT(req: NextRequest) {
  const guard = await requireAccess(req, 'support')
  if (guard.denied) return guard.denied
  try {
    const b = (await readJson(req, 2_000)) as { id?: unknown; name?: unknown; title?: unknown; color?: unknown } | null
    const name = cleanLine(b?.name, 40)
    if (name.length < 2) return fail('نام کارشناس را وارد کنید.')
    const title = cleanLine(b?.title, 40)
    const color = typeof b?.color === 'string' && HEX.test(b.color) ? b.color : '#e23b4e'
    const sql = await db()
    if (!guard.actor.owner) {
      const mine = await ownAgentId(sql, guard.actor)
      if (!mine) return fail('server_error', 500)
      await sql`UPDATE support_agents SET name = ${name}, title = ${title}, color = ${color} WHERE id = ${mine} AND staff_username = ${guard.actor.username}`
      return NextResponse.json({ id: mine }, { headers })
    }
    if (typeof b?.id === 'string' && b.id) {
      const r = await sql`UPDATE support_agents SET name = ${name}, title = ${title}, color = ${color} WHERE id = ${b.id} RETURNING id`
      if (r.length === 0) return fail('not_found', 404)
      return NextResponse.json({ id: b.id }, { headers })
    }
    const count = (await sql`SELECT count(*)::int AS n FROM support_agents`) as { n: number }[]
    if ((count[0]?.n ?? 0) >= 30) return fail('حداکثر ۳۰ کارشناس مجاز است.')
    const id = 'a_' + randomBytes(6).toString('hex')
    await sql`INSERT INTO support_agents (id, name, title, color) VALUES (${id}, ${name}, ${title}, ${color})`
    return NextResponse.json({ id }, { headers })
  } catch (e) {
    console.error('[PUT /api/admin/support/agents]', e)
    return fail('server_error', 500)
  }
}

/** DELETE ?id= — فقط مالک (همکار نمی‌تواند هیچ کارشناسی را حذف کند) */
export async function DELETE(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const id = req.nextUrl.searchParams.get('id') ?? ''
    if (!id) return fail('bad_request')
    const sql = await db()
    await sql`DELETE FROM support_agents WHERE id = ${id}`
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[DELETE /api/admin/support/agents]', e)
    return fail('server_error', 500)
  }
}
