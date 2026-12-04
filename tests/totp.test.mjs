import test from 'node:test'
import assert from 'node:assert/strict'
import { base32Decode, base32Encode, hotp, verifyTotp } from '../lib/totp.ts'

// بردارهای رسمی RFC 4226 (کلید ASCII «12345678901234567890»)
const KEY = new TextEncoder().encode('12345678901234567890')
const HOTP_VECTORS = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489']

test('HOTP مطابق RFC 4226', async () => {
  for (let i = 0; i < HOTP_VECTORS.length; i++) assert.equal(await hotp(KEY, i), HOTP_VECTORS[i])
})

test('Base32 رفت‌وبرگشتی است', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17])
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes)
  assert.equal(base32Encode(KEY), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
})

test('TOTP: پنجرهٔ ±۱ گام و رد کد اشتباه', async () => {
  const secret = base32Encode(KEY)
  const t = 59_000 // RFC 6238: زمان 59 ثانیه ⇒ گام 1 ⇒ کد 8 رقمی 94287082 ⇒ 6 رقمی 287082
  assert.equal(await verifyTotp(secret, '287082', t), true)
  assert.equal(await verifyTotp(secret, '287082', t + 30_000), true) // یک گام بعد هنوز مجاز
  assert.equal(await verifyTotp(secret, '287082', t + 120_000), false)
  assert.equal(await verifyTotp(secret, '000000', t), false)
  assert.equal(await verifyTotp(secret, '12345', t), false)
  assert.equal(await verifyTotp(secret, 'abcdef', t), false)
})
