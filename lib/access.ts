import { NextResponse, type NextRequest } from 'next/server'
import { ADMIN_COOKIE, verifySession } from './auth'
import { badOrigin } from './http'
import { db } from './db'
import { ALL_PERMISSIONS, isPermission, roleLabel, type Permission } from './permissions'
import { pwVersion } from './password'
import { clientIp } from './rate-limit'

/** هویت و دسترسی کسی که پنل مدیریت را باز کرده است. */
export type Actor = {
  username: string
  name: string
  owner: boolean
  role: string
  permissions: Permission[]
}

const headers = { 'Cache-Control': 'no-store' }

/**
 * از روی کوکی نشست، «همین لحظه» دسترسی را از دیتابیس می‌خواند؛ پس غیرفعال‌کردن همکار یا تغییر دسترسی‌اش
 * بلافاصله روی نشست‌های باز هم اثر می‌گذارد. مالک (حساب env) همیشه همهٔ دسترسی‌ها را دارد.
 */
export async function actorFromToken(token: string | undefined | null): Promise<Actor | null> {
  const s = await verifySession(token)
  if (!s) return null
  if (s.k !== 's') return { username: s.u, name: s.u, owner: true, role: 'مالک', permissions: [...ALL_PERMISSIONS] }
  const sql = await db()
  const rows = await sql`SELECT username, display_name, role, role_label, permissions, active, password_hash FROM staff WHERE username = ${s.u} LIMIT 1`
  const r = rows[0]
  if (!r || !r.active) return null
  // تغییر/بازنشانی رمز ⇒ همهٔ نشست‌های قبلی این همکار بی‌اعتبار می‌شوند (توکن‌های بدون نسخهٔ رمز هم رد می‌شوند)
  if (!s.v || s.v !== pwVersion(String(r.password_hash))) return null
  const perms = Array.isArray(r.permissions) ? (r.permissions as unknown[]).filter(isPermission) : []
  return { username: String(r.username), name: String(r.display_name), owner: false, role: roleLabel(String(r.role), String(r.role_label ?? '')), permissions: perms }
}

type Guard = { denied: NextResponse; actor?: undefined } | { denied?: undefined; actor: Actor }

/**
 * در ابتدای هر API مدیر صدا زده می‌شود.
 *  need: یک دسترسی، آرایه‌ای از دسترسی‌ها (هرکدام کافی است)، یا 'owner' (فقط مالک). بدون need ⇒ فقط واردبودن.
 * مثال: const g = await requireAccess(req, 'orders'); if (g.denied) return g.denied
 */
export async function requireAccess(req: NextRequest, need?: Permission | Permission[] | 'owner'): Promise<Guard> {
  let actor: Actor | null = null
  try {
    actor = await actorFromToken(req.cookies.get(ADMIN_COOKIE)?.value)
  } catch (e) {
    console.error('[access]', e)
    return { denied: NextResponse.json({ error: 'server_error' }, { status: 500, headers }) }
  }
  if (!actor) return { denied: NextResponse.json({ error: 'unauthorized' }, { status: 401, headers }) }

  // دفاع در عمق در برابر CSRF (علاوه بر SameSite=Strict): درخواست‌های تغییردهنده باید هم‌مبدأ باشند
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (badOrigin(req)) return { denied: NextResponse.json({ error: 'bad_origin' }, { status: 403, headers }) }
  }

  if (need === 'owner') {
    if (!actor.owner) return { denied: NextResponse.json({ error: 'این بخش فقط برای مالک است.' }, { status: 403, headers }) }
  } else if (need) {
    const list = Array.isArray(need) ? need : [need]
    if (!actor.owner && !list.some((p) => actor.permissions.includes(p))) {
      return { denied: NextResponse.json({ error: 'دسترسی این بخش برای حساب شما فعال نیست.' }, { status: 403, headers }) }
    }
  }
  return { actor }
}

export const can = (actor: Actor, p: Permission) => actor.owner || actor.permissions.includes(p)

/** ثبت در گزارش فعالیت‌ها (برای نظارت مالک). شکست آن هرگز عملیات اصلی را خراب نمی‌کند. */
export async function audit(actor: Actor | string, action: string, target = '', detail = '', req?: NextRequest) {
  try {
    const sql = await db()
    const who = typeof actor === 'string' ? actor : actor.username
    const kind = typeof actor === 'string' ? 'staff' : actor.owner ? 'owner' : 'staff'
    await sql`
      INSERT INTO audit_log (actor, actor_kind, action, target, detail, ip)
      VALUES (${who}, ${kind}, ${action}, ${target.slice(0, 120)}, ${detail.slice(0, 500)}, ${req ? clientIp(req) : ''})`
  } catch (e) {
    console.warn('[audit] failed', e)
  }
}
