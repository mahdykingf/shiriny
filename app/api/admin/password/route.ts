import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { readJson } from '@/lib/http'
import { cleanPassword, passwordVariants } from '@/lib/clean-password'
import { MIN_PASSWORD, hashPassword, verifyPassword } from '@/lib/password'
import { addHit, hitCount } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/** POST { current, next } — تغییر رمز خودِ همکار. رمز مالک در متغیرهای محیطی سرور تغییر می‌کند. */
export async function POST(req: NextRequest) {
  const guard = await requireAccess(req)
  if (guard.denied) return guard.denied
  if (guard.actor.owner) return fail('رمز مالک را در تنظیمات سرور (ADMIN_PASSWORD) تغییر دهید.')
  try {
    const key = `pw:${guard.actor.username}`
    if ((await hitCount(key, 900)) >= 5) return fail('تلاش‌های ناموفق زیاد بود؛ کمی بعد دوباره تلاش کنید.', 429)
    const b = (await readJson(req, 1_000)) as { current?: unknown; next?: unknown } | null
    const next = typeof b?.next === 'string' ? cleanPassword(b.next) : ''
    if (next.length < MIN_PASSWORD || next.length > 100) return fail(`رمز جدید حداقل ${MIN_PASSWORD} نویسه باشد.`)
    const sql = await db()
    const r = (await sql`SELECT password_hash FROM staff WHERE username = ${guard.actor.username} LIMIT 1`)[0]
    if (!r || typeof b?.current !== 'string' || !(await Promise.all(passwordVariants(b.current).map((v) => verifyPassword(v, String(r.password_hash))))).some(Boolean)) {
      await addHit(key)
      return fail('رمز فعلی اشتباه است.', 403)
    }
    await sql`UPDATE staff SET password_hash = ${await hashPassword(next)} WHERE username = ${guard.actor.username}`
    void audit(guard.actor, 'password_change', guard.actor.username, '', req)
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[POST /api/admin/password]', e)
    return fail('server_error', 500)
  }
}
