import { NextResponse, type NextRequest } from 'next/server'
import { badOrigin } from './http'

export const ADMIN_COOKIE = 'sh_admin'
const SESSION_SECONDS = 60 * 60 * 8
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

async function hmacKey() {
  const secret = process.env.ADMIN_SESSION_SECRET
  if (!secret || secret.length < 32) {
    console.error('[admin] ADMIN_SESSION_SECRET missing or shorter than 32 chars')
    throw new Error('ADMIN_SESSION_SECRET باید حداقل ۳۲ نویسه باشد.')
  }
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

/** kind: 'o' = مالک (env)، 's' = همکار (جدول staff). توکن‌های قدیمی بدون k ⇒ مالک. */
export async function createSessionToken(username: string, kind: 'o' | 's' = 'o', version?: string) {
  const payload = toB64url(enc.encode(JSON.stringify({ u: username, k: kind, ...(version ? { v: version } : {}), exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })))
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(payload)))
  return `${payload}.${toB64url(sig)}`
}

/** نام کاربری و نوع حساب را برمی‌گرداند اگر نشست معتبر و منقضی‌نشده باشد. */
export async function verifySession(token: string | undefined | null): Promise<{ u: string; k: 'o' | 's'; v?: string } | null> {
  if (!token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(), fromB64url(sig), enc.encode(payload))
    if (!ok) return null
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { u?: string; k?: string; v?: string; exp?: number }
    if (!data.u || !data.exp || data.exp < Date.now() / 1000) return null
    return { u: data.u, k: data.k === 's' ? 's' : 'o', ...(typeof data.v === 'string' ? { v: data.v } : {}) }
  } catch {
    return null
  }
}

/** نام کاربری را برمی‌گرداند اگر نشست معتبر باشد (برای proxy و صفحه‌ها؛ سطح دسترسی را requireAccess بررسی می‌کند). */
export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  return (await verifySession(token))?.u ?? null
}

async function sha(s: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))
}

/** مقایسهٔ زمان‌ثابت نام کاربری و رمز با مقادیر محیطی. */
export async function checkCredentials(username: string, password: string) {
  const u = process.env.ADMIN_USERNAME
  const p = process.env.ADMIN_PASSWORD
  if (!u || !p) {
    console.error(`[admin] missing env: ${[!u && 'ADMIN_USERNAME', !p && 'ADMIN_PASSWORD'].filter(Boolean).join(', ')}`)
    throw new Error('ADMIN_USERNAME / ADMIN_PASSWORD تنظیم نشده‌اند.')
  }
  if (p.length < 12) console.warn('[admin] ADMIN_PASSWORD کوتاه‌تر از ۱۲ نویسه است؛ رمز طولانی‌تر بگذارید.')
  const [a1, a2, b1, b2] = await Promise.all([sha(username), sha(password), sha(u), sha(p)])
  let d1 = 0
  let d2 = 0
  for (let i = 0; i < a1.length; i++) {
    d1 |= a1[i] ^ b1[i]
    d2 |= a2[i] ^ b2[i]
  }
  return d1 === 0 && d2 === 0
}

export function sessionCookie(token: string) {
  return {
    name: ADMIN_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: SESSION_SECONDS,
  }
}

/** در ابتدای هر API مدیر صدا زده می‌شود (علاوه بر proxy.ts). null یعنی مجاز. */
export async function requireAdmin(req: NextRequest) {
  const user = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value)
  if (user) {
    // دفاع در عمق در برابر CSRF (علاوه بر SameSite=Strict): درخواست‌های تغییردهنده باید هم‌مبدأ باشند
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (badOrigin(req)) {
        return NextResponse.json({ error: 'bad_origin' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
      }
    }
    return null
  }
  return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
}
