import test from 'node:test'
import assert from 'node:assert/strict'

process.env.ADMIN_SESSION_SECRET = 'x'.repeat(40)
const { generateInviteCode, normalizeInviteCode, INVITE_CODE_RE } = await import('../lib/invite.ts')
const { createCustomerToken, verifyCustomerToken } = await import('../lib/customer-session.ts')

test('کد دعوت ۶ نویسه‌ای معتبر ساخته می‌شود و یکتاست', () => {
  const seen = new Set()
  for (let i = 0; i < 500; i++) {
    const c = generateInviteCode()
    assert.match(c, INVITE_CODE_RE)
    seen.add(c)
  }
  assert.ok(seen.size > 490)
})

test('نرمال‌سازی کد دعوت: حروف کوچک، فاصله، خط تیره و ارقام فارسی', () => {
  assert.equal(normalizeInviteCode(' ab-c ۲3 4 '), 'ABC234')
  assert.equal(normalizeInviteCode('abc-234'), 'ABC234')
  assert.equal(normalizeInviteCode('abc-2345'), null) // ۷ نویسه
  assert.equal(normalizeInviteCode('abc۲۳۴'), 'ABC234')
  assert.equal(normalizeInviteCode('ABCDE'), null)
  assert.equal(normalizeInviteCode('ABC0O1'), null) // نویسه‌های گیج‌کننده مجاز نیستند
  assert.equal(normalizeInviteCode(123456), null)
})

test('نشست مشتری: رفت‌وبرگشت، دست‌کاری و جدا بودن از نشست مدیر', async () => {
  const token = await createCustomerToken('09123456789')
  assert.equal(await verifyCustomerToken(token), '09123456789')

  const [payload, sig] = token.split('.')
  const forged = Buffer.from(JSON.stringify({ p: '09999999999', exp: 9_999_999_999 })).toString('base64url')
  assert.equal(await verifyCustomerToken(`${forged}.${sig}`), null)
  assert.equal(await verifyCustomerToken(`${payload}.${sig.slice(0, -2)}AA`), null)
  assert.equal(await verifyCustomerToken(''), null)
  assert.equal(await verifyCustomerToken(undefined), null)

  // توکن مدیر هرگز به‌عنوان نشست مشتری پذیرفته نمی‌شود (پیشوند امضا فرق دارد)
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(process.env.ADMIN_SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const adminPayload = Buffer.from(JSON.stringify({ p: '09123456789', exp: 9_999_999_999 })).toString('base64url')
  const adminSig = Buffer.from(await crypto.subtle.sign('HMAC', key, enc.encode(adminPayload))).toString('base64url')
  assert.equal(await verifyCustomerToken(`${adminPayload}.${adminSig}`), null)
})
