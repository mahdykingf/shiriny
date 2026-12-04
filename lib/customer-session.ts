import type { NextRequest, NextResponse } from 'next/server'

/**
 * نشست مشتری (کوکی امضاشده، httpOnly) برای عملیات مربوط به کیف پول.
 * ⚠️ تا وقتی ورود با «پیامک واقعی» نباشد، سرور نمی‌تواند مالکیت شماره را تأیید کند؛ فقط /api/users نشست می‌دهد.
 * پس وقتی OTP واقعی اضافه شد، فقط همان‌جا باید پیش از صدور نشست کد پیامکی را راستی‌آزمایی کند (بقیهٔ کد آماده است).
 * امضا با پیشوند «cust.» جدا از نشست مدیر است؛ توکن مشتری هرگز به‌جای توکن مدیر پذیرفته نمی‌شود.
 */
export const CUSTOMER_COOKIE = 'sh_cust'
const SESSION_SECONDS = 60 * 60 * 24 * 30
const enc = new TextEncoder()

function toB64url(bytes: Uint8Array) {
  let s = ''
  bytes.forEach((b) => (s += String.fromCharCode(b)))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromB64url(s: string) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function key() {
  const secret = process.env.ADMIN_SESSION_SECRET
  if (!secret || secret.length < 32) throw new Error('ADMIN_SESSION_SECRET باید حداقل ۳۲ نویسه باشد.')
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function createCustomerToken(phone: string) {
  const payload = toB64url(enc.encode(JSON.stringify({ p: phone, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })))
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(), enc.encode('cust.' + payload)))
  return `${payload}.${toB64url(sig)}`
}

export async function verifyCustomerToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(), fromB64url(sig), enc.encode('cust.' + payload))
    if (!ok) return null
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { p?: string; exp?: number }
    if (!data.p || !data.exp || data.exp < Date.now() / 1000 || !/^09\d{9}$/.test(data.p)) return null
    return data.p
  } catch {
    return null
  }
}

/** شمارهٔ مشتریِ واردشده (از کوکی) یا null */
export async function customerPhone(req: NextRequest) {
  return verifyCustomerToken(req.cookies.get(CUSTOMER_COOKIE)?.value)
}

export async function setCustomerSession(res: NextResponse, phone: string) {
  res.cookies.set({
    name: CUSTOMER_COOKIE,
    value: await createCustomerToken(phone),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
}

export function clearCustomerSession(res: NextResponse) {
  res.cookies.set({ name: CUSTOMER_COOKIE, value: '', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 })
}

/**
 * تا وقتی تأیید موبایل با پیامک «واقعی» (سمت سرور) نداریم، صدور نشست برای شمارهٔ دیگران خطرناک است.
 * ALLOW_UNVERIFIED_CUSTOMER_LOGIN=1 رفتار قدیمی (صدور آزاد نشست برای هر شماره) را برمی‌گرداند؛ پیش‌فرض خاموش است.
 */
export const unverifiedLoginAllowed = () => process.env.ALLOW_UNVERIFIED_CUSTOMER_LOGIN === '1'

/** نشست معتبرِ «همین شماره» لازم است (برای گردونه/قرعه‌کشی/کیف پول). با سوییچ بالا آزاد می‌شود. */
export async function sessionMatches(req: NextRequest, phone: string) {
  if (unverifiedLoginAllowed()) return true
  return (await customerPhone(req)) === phone
}

/** تمدید لغزندهٔ نشست: مشتری فعال هرگز بیرون انداخته نمی‌شود (هر پاسخ موفق، ۳۰ روز از نو). */
export async function renewCustomerSession(res: NextResponse, phone: string) {
  await setCustomerSession(res, phone)
}
