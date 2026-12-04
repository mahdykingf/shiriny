import { randomInt } from 'node:crypto'

// بدون نویسه‌های گیج‌کننده (۰ O ۱ I L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const INVITE_CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/

/** کد دعوت ۶ نویسه‌ای با CSPRNG (≈ ۸۸۷ میلیون حالت). */
export function generateInviteCode() {
  let s = ''
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)]
  return s
}

/** ورودی کاربر (حروف کوچک، فاصله، خط تیره، ارقام فارسی) را به قالب استاندارد برمی‌گرداند؛ نامعتبر ⇒ null. */
export function normalizeInviteCode(input: unknown): string | null {
  if (typeof input !== 'string') return null
  // ارقام فارسی و عربی ⇒ لاتین (مستقل از lib/format تا بدون وابستگی تست شود)
  const latin = input.replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  const s = latin.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return INVITE_CODE_RE.test(s) ? s : null
}
