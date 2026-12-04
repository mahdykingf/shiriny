// TOTP (RFC 6238) بدون وابستگی؛ با Web Crypto. برای ورود دومرحلهٔ مدیر (سازگار با Google Authenticator / Authy / 2FAS).
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Decode(input: string): Uint8Array {
  const s = input.replace(/[\s=-]+/g, '').toUpperCase()
  const out: number[] = []
  let bits = 0
  let val = 0
  for (const ch of s) {
    const idx = B32.indexOf(ch)
    if (idx < 0) throw new Error('کلید TOTP باید Base32 (حروف A-Z و ارقام 2-7) باشد.')
    val = (val << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 0xff)
      bits -= 8
      val &= (1 << bits) - 1
    }
  }
  return new Uint8Array(out)
}

export function base32Encode(bytes: Uint8Array): string {
  let out = ''
  let bits = 0
  let val = 0
  for (const b of bytes) {
    val = (val << 8) | b
    bits += 8
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31]
      bits -= 5
    }
    val &= (1 << bits) - 1
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31]
  return out
}

export async function hotp(secret: Uint8Array, counter: number, digits = 6): Promise<string> {
  const msg = new Uint8Array(8)
  let c = counter
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff
    c = Math.floor(c / 256)
  }
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg))
  const o = h[h.length - 1] & 0x0f
  const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(bin % 10 ** digits).padStart(digits, '0')
}

/** کد ۶ رقمی را با پنجرهٔ ±۱ گام (۳۰ ثانیه) بررسی می‌کند؛ مقایسه زمان‌ثابت است. */
export async function verifyTotp(secretBase32: string, code: string, now = Date.now(), window = 1): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false
  const secret = base32Decode(secretBase32)
  const step = Math.floor(now / 1000 / 30)
  let ok = false
  for (let w = -window; w <= window; w++) {
    const expected = await hotp(secret, step + w)
    let diff = 0
    for (let i = 0; i < 6; i++) diff |= expected.charCodeAt(i) ^ code.charCodeAt(i)
    if (diff === 0) ok = true
  }
  return ok
}
