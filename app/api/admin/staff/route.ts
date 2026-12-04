import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { readJson } from '@/lib/http'
import { cleanPassword } from '@/lib/clean-password'
import { MIN_PASSWORD, hashPassword } from '@/lib/password'
import { ROLE_PRESETS, isPermission, type Permission } from '@/lib/permissions'
import { randomBytes } from 'node:crypto'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })
const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/
const MAX_STAFF = 50

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const cleanPerms = (v: unknown): Permission[] => (Array.isArray(v) ? [...new Set(v.filter(isPermission))] : [])
const cleanRole = (v: unknown) => (typeof v === 'string' && ROLE_PRESETS.some((r) => r.id === v) ? v : 'custom')

type Row = Record<string, unknown>
const view = (r: Row) => ({
  id: String(r.id),
  username: String(r.username),
  displayName: String(r.display_name),
  role: String(r.role),
  roleLabel: String(r.role_label ?? ''),
  permissions: (Array.isArray(r.permissions) ? r.permissions : []).filter(isPermission),
  active: Boolean(r.active),
  note: String(r.note ?? ''),
  createdBy: String(r.created_by ?? ''),
  createdAt: new Date(r.created_at as string).toISOString(),
  lastLoginAt: r.last_login_at ? new Date(r.last_login_at as string).toISOString() : null,
})

/** فقط مالک: فهرست همکاران (بدون هش رمز) */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    const rows = await sql`SELECT id, username, display_name, role, role_label, permissions, active, note, created_by, created_at, last_login_at FROM staff ORDER BY created_at`
    return NextResponse.json({ staff: rows.map(view) }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/staff]', e)
    return fail('server_error', 500)
  }
}

/** ساخت حساب: { username, displayName, password, role, roleLabel?, permissions[], note? } */
export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const b = (await readJson(req, 4_000)) as Record<string, unknown> | null
    const username = clean(b?.username, 32).toLowerCase()
    const displayName = clean(b?.displayName, 40)
    const password = typeof b?.password === 'string' ? cleanPassword(b.password) : ''
    if (!USERNAME_RE.test(username)) return fail('نام کاربری ۳ تا ۳۲ نویسه و فقط حروف انگلیسی کوچک، عدد و . _ - باشد.')
    if (username === (process.env.ADMIN_USERNAME ?? '').trim().toLowerCase()) return fail('این نام کاربری برای مالک رزرو است.')
    if (displayName.length < 2) return fail('نام نمایشی را وارد کنید.')
    if (password.length < MIN_PASSWORD || password.length > 100) return fail(`رمز عبور حداقل ${MIN_PASSWORD} نویسه باشد.`)
    const role = cleanRole(b?.role)
    const perms = cleanPerms(b?.permissions)
    const sql = await db()
    const n = (await sql`SELECT count(*)::int AS n FROM staff`) as { n: number }[]
    if ((n[0]?.n ?? 0) >= MAX_STAFF) return fail(`حداکثر ${MAX_STAFF} حساب همکار مجاز است.`)
    const dup = await sql`SELECT 1 FROM staff WHERE username = ${username} LIMIT 1`
    if (dup.length > 0) return fail('این نام کاربری قبلاً ساخته شده است.', 409)
    const id = 's_' + randomBytes(6).toString('hex')
    await sql`
      INSERT INTO staff (id, username, display_name, role, role_label, permissions, password_hash, note, created_by)
      VALUES (${id}, ${username}, ${displayName}, ${role}, ${role === 'custom' ? clean(b?.roleLabel, 30) : ''}, ${JSON.stringify(perms)}::jsonb,
              ${await hashPassword(password)}, ${clean(b?.note, 200)}, ${guard.actor.username})`
    void audit(guard.actor, 'staff_create', username, `نقش: ${role} | دسترسی‌ها: ${perms.join(',')}`, req)
    return NextResponse.json({ id }, { headers })
  } catch (e) {
    console.error('[POST /api/admin/staff]', e)
    return fail('server_error', 500)
  }
}

/** ویرایش: { id, displayName?, role?, roleLabel?, permissions?, active?, note?, password? (بازنشانی رمز) } */
export async function PUT(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const b = (await readJson(req, 4_000)) as Record<string, unknown> | null
    const id = typeof b?.id === 'string' ? b.id : ''
    if (!id) return fail('bad_request')
    const sql = await db()
    const cur = (await sql`SELECT username, display_name, role, role_label, permissions, active, note FROM staff WHERE id = ${id} LIMIT 1`)[0]
    if (!cur) return fail('not_found', 404)

    const displayName = b?.displayName !== undefined ? clean(b.displayName, 40) : String(cur.display_name)
    if (displayName.length < 2) return fail('نام نمایشی را وارد کنید.')
    const role = b?.role !== undefined ? cleanRole(b.role) : String(cur.role)
    const roleLabel = role === 'custom' ? (b?.roleLabel !== undefined ? clean(b.roleLabel, 30) : String(cur.role_label ?? '')) : ''
    const perms = b?.permissions !== undefined ? cleanPerms(b.permissions) : (cur.permissions as unknown[]).filter(isPermission)
    const active = typeof b?.active === 'boolean' ? b.active : Boolean(cur.active)
    const note = b?.note !== undefined ? clean(b.note, 200) : String(cur.note ?? '')

    await sql`UPDATE staff SET display_name = ${displayName}, role = ${role}, role_label = ${roleLabel}, permissions = ${JSON.stringify(perms)}::jsonb, active = ${active}, note = ${note} WHERE id = ${id}`
    let reset = false
    if (typeof b?.password === 'string' && b.password !== '') {
      const pw = cleanPassword(b.password)
      if (pw.length < MIN_PASSWORD || pw.length > 100) return fail(`رمز عبور حداقل ${MIN_PASSWORD} نویسه باشد.`)
      await sql`UPDATE staff SET password_hash = ${await hashPassword(pw)} WHERE id = ${id}`
      reset = true
    }
    const changes = [
      cur.active !== active ? (active ? 'فعال شد' : 'غیرفعال شد') : '',
      JSON.stringify((cur.permissions as unknown[]).filter(isPermission).sort()) !== JSON.stringify([...perms].sort()) ? `دسترسی‌ها: ${perms.join(',') || '—'}` : '',
      String(cur.role) !== role ? `نقش: ${role}` : '',
      reset ? 'رمز بازنشانی شد' : '',
    ].filter(Boolean)
    void audit(guard.actor, 'staff_update', String(cur.username), changes.join(' | ') || 'ویرایش مشخصات', req)
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[PUT /api/admin/staff]', e)
    return fail('server_error', 500)
  }
}

/** DELETE ?id= */
export async function DELETE(req: NextRequest) {
  const guard = await requireAccess(req, 'owner')
  if (guard.denied) return guard.denied
  try {
    const id = req.nextUrl.searchParams.get('id') ?? ''
    if (!id) return fail('bad_request')
    const sql = await db()
    const r = await sql`DELETE FROM staff WHERE id = ${id} RETURNING username`
    if (r.length === 0) return fail('not_found', 404)
    void audit(guard.actor, 'staff_delete', String(r[0].username), '', req)
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[DELETE /api/admin/staff]', e)
    return fail('server_error', 500)
  }
}
