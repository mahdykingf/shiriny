import test from 'node:test'
import assert from 'node:assert/strict'

process.env.ADMIN_SESSION_SECRET = 'y'.repeat(40)
// auth.ts از next/server import می‌کند؛ بدون «pnpm install» این تست رد می‌شود (مثل تست‌های sharp)
let auth = null
try {
  auth = await import('../lib/auth.ts')
} catch {}
const { hashPassword, pwVersion } = await import('../lib/password.ts')
const { csvCell } = await import('../lib/csv.ts')
const { crossSite } = await import('../lib/http.ts')

test('نشست همکار: نسخهٔ رمز در توکن می‌ماند و دست‌کاری آن امضا را باطل می‌کند', { skip: !auth && 'next نصب نیست (pnpm install)' }, async () => {
  const { createSessionToken, verifySession } = auth
  const h = await hashPassword('Another-Pass-77')
  const v = pwVersion(h)
  const t = await createSessionToken('ali', 's', v)
  const s = await verifySession(t)
  assert.deepEqual(s, { u: 'ali', k: 's', v })
  // توکن مالک بدون v همچنان معتبر است
  assert.deepEqual(await verifySession(await createSessionToken('owner', 'o')), { u: 'owner', k: 'o' })
  // تغییر v در payload ⇒ امضا نامعتبر
  const [payload, sig] = t.split('.')
  const obj = JSON.parse(Buffer.from(payload, 'base64url').toString())
  obj.v = 'ffffffffffffffff'
  const forged = Buffer.from(JSON.stringify(obj)).toString('base64url')
  assert.equal(await verifySession(`${forged}.${sig}`), null)
})

test('نسخهٔ رمز: با رمز/هش جدید عوض می‌شود و ثابت است', async () => {
  const h1 = await hashPassword('Same-Password-1')
  const h2 = await hashPassword('Same-Password-1') // نمک متفاوت ⇒ هش متفاوت ⇒ نشست‌های قدیمی بی‌اعتبار
  assert.equal(pwVersion(h1), pwVersion(h1))
  assert.notEqual(pwVersion(h1), pwVersion(h2))
  assert.match(pwVersion(h1), /^[0-9a-f]{16}$/)
})

test('CSV: فرمول‌ها خنثی می‌شوند و نقل‌قول دوبل escape می‌شود', () => {
  assert.equal(csvCell('=HYPERLINK("http://x")'), `"'=HYPERLINK(""http://x"")"`)
  assert.equal(csvCell('+98912'), `"'+98912"`)
  assert.equal(csvCell('-2+3'), `"'-2+3"`)
  assert.equal(csvCell('@SUM(A1)'), `"'@SUM(A1)"`)
  assert.equal(csvCell('\tcmd'), `"'\tcmd"`)
  assert.equal(csvCell('علی رضایی'), '"علی رضایی"')
  assert.equal(csvCell('a\u0000b'), '"ab"')
})

test('crossSite: مبدأ متفاوت یا Sec-Fetch-Site=cross-site رد؛ هم‌مبدأ و کلاینت غیرمرورگری مجاز', () => {
  const mk = (h) => ({ headers: { get: (k) => h[k.toLowerCase()] ?? null }, nextUrl: { origin: 'https://shop.ir' } })
  assert.equal(crossSite(mk({ origin: 'https://evil.com' })), true)
  assert.equal(crossSite(mk({ 'sec-fetch-site': 'cross-site' })), true)
  assert.equal(crossSite(mk({ origin: 'https://shop.ir', 'sec-fetch-site': 'same-origin' })), false)
  assert.equal(crossSite(mk({})), false)
})
