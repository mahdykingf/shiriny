import { NextResponse, type NextRequest } from 'next/server'
import { checkCredentials, createSessionToken, sessionCookie } from '@/lib/auth'
import { audit } from '@/lib/access'
import { db } from '@/lib/db'
import { crossSite, readJson } from '@/lib/http'
import { passwordVariants } from '@/lib/clean-password'
import { hashPassword, pwVersion, verifyPassword } from '@/lib/password'
import { addHit, clientIp, hitCount, limited } from '@/lib/rate-limit'
import { verifyTotp } from '@/lib/totp'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

// برای نام‌کاربری ناموجود هم یک بار هش بررسی می‌شود تا زمان پاسخ، وجود یا نبود حساب را لو ندهد
let dummyHash: Promise<string> | undefined

/**
 * ورود به پنل: ابتدا حساب مالک (ADMIN_USERNAME/ADMIN_PASSWORD، و کد دومرحله‌ای اگر ADMIN_TOTP_SECRET تنظیم باشد)،
 * اگر مالک نبود، حساب همکار (جدول staff؛ فقط حساب‌های فعال).
 * محدودیت تلاش (fail-closed؛ با خرابی دیتابیس هم دور زده نمی‌شود): ۵ ورود ناموفق در ۱۵ دقیقه برای هر IP
 * و ۱۰ ورود ناموفق در ۱۵ دقیقه برای هر «نام کاربری» (جلوگیری از حدس رمز با چند IP). هر کد TOTP فقط یک‌بار قابل استفاده است (ضد replay).
 */
export async function POST(req: NextRequest) {
  const key = `login:${clientIp(req)}`
  let userKey = ''
  try {
    const tooMany = () => NextResponse.json({ error: 'تلاش‌های ناموفق زیاد بود؛ ۱۵ دقیقه دیگر دوباره تلاش کنید.' }, { status: 429, headers })
    if ((await hitCount(key, 900, true)) >= 5) return tooMany()
    if (crossSite(req)) return NextResponse.json({ error: 'bad_origin' }, { status: 403, headers })
    const { username, password, code } = ((await readJson(req, 2_000)) ?? {}) as { username?: unknown; password?: unknown; code?: unknown }
    const user = typeof username === 'string' ? username.trim() : ''
    const rawPass = typeof password === 'string' ? password : ''
    // فاصله/خط جدید اضافهٔ ابتدا و انتهای رمز (کپی/پیست) نادیده گرفته می‌شود؛ ورودی خام هم به‌عنوان جایگزین برای حساب‌های قدیمی امتحان می‌شود
    const variants = passwordVariants(rawPass)
    const pass = variants[0]
    userKey = `login-user:${user.toLowerCase().slice(0, 64)}`
    if (user && (await hitCount(userKey, 900, true)) >= 10) return tooMany()

    const totpSecret = process.env.ADMIN_TOTP_SECRET?.trim()
    let ownerPass = false
    if (user && pass) for (const v of variants) if (!ownerPass && v && (await checkCredentials(user, v))) ownerPass = true
    let totpOk = !totpSecret
    if (totpSecret && ownerPass && typeof code === 'string') {
      const c = code.replace(/\s/g, '')
      // کد معتبر فقط یک‌بار (۲ دقیقه) پذیرفته می‌شود؛ دوباره‌استفاده از کدِ دیده‌شده (replay) رد می‌شود
      totpOk = (await verifyTotp(totpSecret, c)) && !(await limited('totp-used', c, 1, 120, { failClosed: true }))
    }
    const ownerOk = ownerPass && totpOk

    let session: { u: string; k: 'o' | 's'; v?: string } | null = ownerOk ? { u: user, k: 'o' } : null
    if (!session && !ownerPass && user && pass && user.length <= 64 && rawPass.length <= 200) {
      const sql = await db()
      const rows = await sql`SELECT username, password_hash, active FROM staff WHERE username = ${user.toLowerCase()} LIMIT 1`
      const r = rows[0]
      dummyHash ??= hashPassword('dummy-password-for-timing')
      const hash = r ? String(r.password_hash) : await dummyHash
      let okPass = false
      for (const v of variants) if (!okPass && v) okPass = await verifyPassword(v, hash)
      if (r && okPass && r.active) {
        session = { u: String(r.username), k: 's', v: pwVersion(String(r.password_hash)) }
        await sql`UPDATE staff SET last_login_at = now() WHERE username = ${session.u}`
        await sql`DELETE FROM audit_log WHERE at < now() - interval '180 days'`.catch(() => undefined)
      }
    }

    if (!session) {
      await addHit(key)
      if (userKey) await addHit(userKey)
      await new Promise((r) => setTimeout(r, 700))
      console.warn('[admin] failed login')
      void audit(user ? `؟${user.slice(0, 32)}` : '؟', 'login_failed', '', '', req)
      return NextResponse.json({ error: totpSecret ? 'نام کاربری، رمز عبور یا کد دومرحله‌ای اشتباه است.' : 'نام کاربری یا رمز عبور اشتباه است.' }, { status: 401, headers })
    }
    console.log('[admin] login ok')
    void audit(session.u, 'login', session.k === 'o' ? 'مالک' : 'همکار', '', req)
    const res = NextResponse.json({ ok: true }, { headers })
    res.cookies.set(sessionCookie(await createSessionToken(session.u, session.k, session.v)))
    return res
  } catch (e) {
    console.error('[admin login]', e)
    return NextResponse.json({ error: 'تنظیمات ورود مدیر روی سرور کامل نیست.' }, { status: 500, headers })
  }
}
