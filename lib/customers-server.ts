import { db } from './db'
import { normalizeDigits } from './format'
import { generateInviteCode } from './invite'

type Sql = Awaited<ReturnType<typeof db>>

export const cleanPhone = (v: unknown) => normalizeDigits(typeof v === 'string' ? v.trim().slice(0, 20) : '').replace(/\D/g, '')
export const isMobile = (p: string) => /^09\d{9}$/.test(p)

export type CustomerUpsert = {
  phone: string
  name: string
  /** true فقط وقتی کاربر واقعاً ثبت‌نام کرده است (نه خرید مهمان) */
  registered?: boolean
  /** کاربر همین حالا قوانین را پذیرفته است؛ زمان اولین پذیرش حفظ می‌شود */
  terms?: boolean
  /** undefined = بدون تغییر؛ true/false = ثبت موافقت یا لغو آن */
  sms?: boolean
  source: 'register' | 'checkout' | 'legacy'
  /** شهر مشتری (دیگر هنگام ثبت سفارش گرفته نمی‌شود؛ مقدار قدیمی حفظ می‌شود) */
  city?: string
}

/** ایجاد یا به‌روزرسانی مشتری. رضایت پیامک فقط وقتی sms مشخص باشد تغییر می‌کند (خریدی که تیک نزده، رضایت قبلی را لغو نمی‌کند). */
export async function upsertCustomer(sql: Sql, c: CustomerUpsert) {
  const now = new Date().toISOString()
  const termsAt = c.terms ? now : null
  const smsProvided = c.sms !== undefined
  const sms = c.sms === true
  await sql`
    INSERT INTO customers (phone, name, registered, terms_accepted_at, sms_consent, sms_consent_at, source, city)
    VALUES (${c.phone}, ${c.name}, ${Boolean(c.registered)}::boolean, ${termsAt}::timestamptz, ${sms}::boolean, ${smsProvided ? now : null}::timestamptz, ${c.source}, ${c.city ?? null}::text)
    ON CONFLICT (phone) DO UPDATE SET
      name = CASE WHEN ${Boolean(c.registered)}::boolean THEN EXCLUDED.name ELSE customers.name END,
      registered = customers.registered OR EXCLUDED.registered,
      terms_accepted_at = COALESCE(customers.terms_accepted_at, EXCLUDED.terms_accepted_at),
      sms_consent = CASE WHEN ${smsProvided}::boolean THEN ${sms}::boolean ELSE customers.sms_consent END,
      sms_consent_at = CASE WHEN ${smsProvided}::boolean AND ${sms}::boolean IS DISTINCT FROM customers.sms_consent THEN now() ELSE customers.sms_consent_at END,
      city = COALESCE(EXCLUDED.city, customers.city),
      last_seen_at = now()`
}

/** مشتری ثبت‌نام‌شده (برای شرکت در قرعه‌کشی و گردونه) */
export async function getRegistered(sql: Sql, phone: string) {
  const r = await sql`SELECT phone, name FROM customers WHERE phone = ${phone} AND registered LIMIT 1`
  return r[0] as { phone: string; name: string } | undefined
}

/** هر مشتری یک کد دعوت یکتا دارد؛ اگر هنوز نداشته باشد ساخته می‌شود (برای کاربران قدیمی هم). */
export async function ensureInviteCode(sql: Sql, phone: string): Promise<string> {
  const read = async () => ((await sql`SELECT invite_code FROM customers WHERE phone = ${phone} LIMIT 1`)[0]?.invite_code as string | null | undefined) ?? null
  const cur = await read()
  if (cur) return cur
  for (let i = 0; i < 8; i++) {
    try {
      const r = await sql`UPDATE customers SET invite_code = ${generateInviteCode()} WHERE phone = ${phone} AND invite_code IS NULL RETURNING invite_code`
      if (r[0]) return r[0].invite_code as string
      const again = await read()
      if (again) return again
    } catch {
      // برخورد نادر با کد مشتری دیگر (ایندکس یکتا) ⇒ کد جدید امتحان می‌شود
    }
  }
  throw new Error('invite code generation failed')
}
