import { randomInt } from 'node:crypto'

// بدون حروف/ارقام گیج‌کننده (۰ O ۱ I L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/**
 * کد پیگیری غیرقابل‌حدس: ۸ نویسه از ۳۱ نویسه با crypto.randomInt (CSPRNG)
 * ≈ ۸٫۵ × ۱۰¹۱ حالت. نمونه: SH-7KQ2-M9XD
 */
export function generateTrackingCode() {
  let s = ''
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)]
  return `SH-${s.slice(0, 4)}-${s.slice(4)}`
}

/** ورودی کاربر (حروف کوچک، فاصله، خط تیره‌های اضافه) را به قالب استاندارد برمی‌گرداند. */
export function normalizeTrackingCode(input: string) {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  // با پیشوند SH (۱۰ نویسه) یا بدون آن (۸ نویسه)؛ کدی که خودش با «SH» شروع می‌شود هم درست تشخیص داده می‌شود
  const body = raw.length === 10 && raw.startsWith('SH') ? raw.slice(2) : raw
  if (body.length !== 8) return null
  return `SH-${body.slice(0, 4)}-${body.slice(4)}`
}

/** کد تحویل ۶ رقمی (۱۰۰۰۰۰ تا ۹۹۹۹۹۹) با CSPRNG؛ مشتری هنگام تحویل سفارش آن را می‌خواند. */
export function generateHandoverCode() {
  return String(randomInt(100_000, 1_000_000))
}
