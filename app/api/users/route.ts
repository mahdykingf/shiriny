import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { crossSite, readJson } from '@/lib/http'
import { cleanPhone, ensureInviteCode, isMobile, upsertCustomer } from '@/lib/customers-server'
import { customerPhone, setCustomerSession, unverifiedLoginAllowed } from '@/lib/customer-session'
import { normalizeInviteCode } from '@/lib/invite'
import { walletApply, walletBalance } from '@/lib/wallet-server'
import { INVITE_BONUS } from '@/lib/seed'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const err = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/**
 * ثبت‌نام و همگام‌سازی حساب مشتری (سمت سرور) تا مدیر بتواند کاربران را ببیند.
 * body: { action: 'register' | 'lookup' | 'touch' | 'sms', phone, name?, terms?, sms?, inviteCode? }
 * register/touch علاوه بر ثبت، نشست مشتری (کوکی sh_cust) را برای کیف پول صادر می‌کنند.
 * کد دعوت: کاربر «جدید» (ثبت‌نام‌نشده و بدون سفارش قبلی) با کد دعوت یک ثبت‌شده، ۳۰٬۰۰۰ تومان در کیف پولش می‌گیرد (یک‌بار به‌ازای هر شماره).
 * ⚠️ تا وقتی تأیید موبایل با پیامک واقعی (سمت سرور) نباشد، هویت شماره تأیید‌شده نیست («کد تأیید» فعلی فقط در مرورگر ساخته و مقایسه می‌شود).
 *    برای جلوگیری از تصاحب کیف پول دیگران: اگر شماره‌ای «موجودی کیف پول» دارد و درخواست، نشست معتبر همان شماره را ندارد،
 *    نشست جدید صادر نمی‌شود (ALLOW_UNVERIFIED_CUSTOMER_LOGIN=1 رفتار قدیمی را برمی‌گرداند). راه‌حل اصلی: OTP پیامکی واقعی.
 */

const LOCKED_MSG = 'برای امنیت کیف پول، ورود روی دستگاه جدید نیازمند تأیید پیامکی واقعی است که هنوز فعال نشده. لطفاً با پشتیبانی تماس بگیرید.'
async function mayIssueSession(req: NextRequest, sql: Awaited<ReturnType<typeof db>>, phone: string) {
  if (unverifiedLoginAllowed()) return true
  if ((await customerPhone(req)) === phone) return true
  return (await walletBalance(sql, phone)) <= 0
}
export async function POST(req: NextRequest) {
  try {
    if (crossSite(req)) return err('bad_origin', 403)
    const ip = clientIp(req)
    if (await limited('users', ip, 60, 600)) return err('تعداد درخواست‌ها زیاد است؛ چند دقیقه بعد دوباره تلاش کنید.', 429)
    const body = (await readJson(req, 4_000)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object') return err('درخواست نامعتبر است.')
    const phone = cleanPhone(body.phone)
    if (!isMobile(phone)) return err('شماره موبایل نامعتبر است.')
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : ''
    const sql = await db()

    switch (body.action) {
      case 'lookup': {
        // شمارش‌گیری حساب‌ها (فهمیدن «این شماره ثبت‌نام کرده») را کند می‌کند
        if (await limited('users-lookup', ip, 30, 600)) return err('تعداد درخواست‌ها زیاد است؛ چند دقیقه بعد دوباره تلاش کنید.', 429)
        const r = await sql`SELECT name, sms_consent FROM customers WHERE phone = ${phone} AND registered LIMIT 1`
        return NextResponse.json({ exists: r.length > 0, name: (r[0]?.name as string | undefined) ?? undefined, sms: Boolean(r[0]?.sms_consent) }, { headers })
      }
      case 'register': {
        if (await limited('users-register', ip, 10, 3600)) return err('تعداد ثبت‌نام از این شبکه زیاد است؛ بعداً تلاش کنید.', 429)
        if (name.length < 2) return err('نام را وارد کنید.')
        if (body.terms !== true) return err('برای ثبت‌نام باید قوانین و حریم خصوصی را بپذیرید.')
        const rawInvite = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : ''
        const invite = rawInvite ? normalizeInviteCode(rawInvite) : null
        if (rawInvite && !invite) return err('کد دعوت معتبر نیست؛ کد ۶ نویسه (حرف و عدد) است.')
        const before = await sql`SELECT registered, name FROM customers WHERE phone = ${phone} LIMIT 1`
        const wasRegistered = Boolean(before[0]?.registered)
        // نام حساب موجود را فقط صاحب نشست می‌تواند عوض کند (جلوگیری از تغییر نام کاربران دیگر با شمارهٔ آن‌ها)
        const keepName = wasRegistered && (await customerPhone(req)) !== phone
        if (wasRegistered && !(await mayIssueSession(req, sql, phone))) return err(LOCKED_MSG, 403)
        let inviter: string | undefined
        if (invite && !wasRegistered) {
          const r = await sql`SELECT phone FROM customers WHERE invite_code = ${invite} AND registered LIMIT 1`
          inviter = r[0]?.phone as string | undefined
          if (!inviter) return err('کد دعوت پیدا نشد؛ آن را بررسی کنید یا خالی بگذارید.')
          if (inviter === phone) return err('نمی‌توانید با کد دعوت خودتان ثبت‌نام کنید.')
        }
        await upsertCustomer(sql, { phone, name: keepName ? String(before[0]?.name ?? name) : name, registered: true, terms: true, sms: body.sms === true ? true : wasRegistered ? undefined : false, source: 'register' })
        await ensureInviteCode(sql, phone)

        let inviteBonus = 0
        let inviteNote: string | undefined
        if (inviter) {
          // هدیه فقط برای کاربر واقعاً جدید: اگر قبلاً (مهمان) سفارشی ثبت کرده، مشمول نمی‌شود
          const hasOrders = (await sql`SELECT 1 FROM orders WHERE phone = ${phone} LIMIT 1`).length > 0
          if (hasOrders) inviteNote = 'این شماره قبلاً سفارش ثبت کرده؛ هدیهٔ کد دعوت فقط برای کاربر جدید است.'
          else if (await limited('invite-bonus', ip, 3, 86400)) inviteNote = 'سقف هدیهٔ کد دعوت برای این شبکه امروز پر شده است.'
          else {
            const w = await walletApply(sql, { phone, delta: INVITE_BONUS, reason: 'invite_bonus', ref: phone, note: 'ثبت‌نام با کد دعوت' })
            if (w.applied) {
              inviteBonus = INVITE_BONUS
              await sql`UPDATE customers SET invited_by = ${inviter} WHERE phone = ${phone} AND invited_by IS NULL`
            }
          }
        }
        const res = NextResponse.json({ ok: true, isNew: !wasRegistered, inviteBonus, inviteNote }, { headers })
        await setCustomerSession(res, phone)
        return res
      }
      case 'touch': {
        // حساب قدیمی که فقط روی مرورگر بوده؛ بدون هیچ رضایتی روی سرور ثبت می‌شود
        if (name.length < 2) return err('نام را وارد کنید.')
        if (!(await mayIssueSession(req, sql, phone))) return err(LOCKED_MSG, 403)
        const cur = await sql`SELECT name FROM customers WHERE phone = ${phone} AND registered LIMIT 1`
        const touchName = cur[0] && (await customerPhone(req)) !== phone ? String(cur[0].name) : name
        await upsertCustomer(sql, { phone, name: touchName, registered: true, source: 'legacy' })
        await ensureInviteCode(sql, phone).catch(() => undefined)
        const res = NextResponse.json({ ok: true }, { headers })
        await setCustomerSession(res, phone)
        return res
      }
      case 'sms': {
        if (typeof body.sms !== 'boolean') return err('درخواست نامعتبر است.')
        const r = await sql`
          UPDATE customers SET sms_consent = ${body.sms}::boolean, sms_consent_at = now(), last_seen_at = now()
          WHERE phone = ${phone} AND sms_consent IS DISTINCT FROM ${body.sms}::boolean RETURNING phone`
        return NextResponse.json({ ok: true, changed: r.length > 0 }, { headers })
      }
      default:
        return err('درخواست نامعتبر است.')
    }
  } catch (e) {
    console.error('[users]', e)
    return err('خطای سرور؛ دوباره تلاش کنید.', 500)
  }
}
