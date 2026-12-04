import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'

const N = 16384
const KEYLEN = 64
const scrypt = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(pw.normalize('NFKC'), salt, KEYLEN, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k as Buffer))))

/** رمز را با scrypt (نمک تصادفی ۱۶ بایتی) هش می‌کند: `s1$<salt>$<hash>` — رمز خام هرگز ذخیره نمی‌شود. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `s1$${salt.toString('base64')}$${(await scrypt(password, salt)).toString('base64')}`
}

/** مقایسهٔ زمان‌ثابت. هش خراب/ناشناخته ⇒ false. */
export async function verifyPassword(password: string, stored: string) {
  const [v, s, h] = stored.split('$')
  if (v !== 's1' || !s || !h) return false
  try {
    const want = Buffer.from(h, 'base64')
    const got = await scrypt(password, Buffer.from(s, 'base64'))
    return want.length === got.length && timingSafeEqual(want, got)
  } catch {
    return false
  }
}

/** رمز تصادفی ۱۲ نویسه‌ای قابل خواندن (بدون نویسه‌های گیج‌کننده) برای حساب جدید یا بازنشانی. */
export function generatePassword() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  let s = ''
  for (let i = 0; i < 12; i++) s += A[randomInt(A.length)]
  return s
}

export const MIN_PASSWORD = 8

/**
 * «نسخهٔ رمز» برای نشست همکار: بخشی از SHA-256 هش رمز ذخیره‌شده. در توکن نشست قرار می‌گیرد؛
 * با تغییر یا بازنشانی رمز عوض می‌شود و همهٔ نشست‌های باز قبلی همان حساب بی‌اعتبار می‌شوند. (هش رمز از آن قابل بازیابی نیست.)
 */
export const pwVersion = (storedHash: string) => createHash('sha256').update('pwv1:' + storedHash).digest('hex').slice(0, 16)
