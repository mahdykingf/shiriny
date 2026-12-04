import test from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword, generatePassword, MIN_PASSWORD } from '../lib/password.ts'
import { ALL_PERMISSIONS, ROLE_PRESETS, isPermission, roleLabel } from '../lib/permissions.ts'

test('هش رمز: درست/غلط، نمک تصادفی، و هش خراب', async () => {
  const h1 = await hashPassword('Correct-Horse-9')
  const h2 = await hashPassword('Correct-Horse-9')
  assert.notEqual(h1, h2) // نمک متفاوت
  assert.ok(h1.startsWith('s1$'))
  assert.equal(await verifyPassword('Correct-Horse-9', h1), true)
  assert.equal(await verifyPassword('correct-horse-9', h1), false)
  assert.equal(await verifyPassword('', h1), false)
  assert.equal(await verifyPassword('x', 'garbage'), false)
  assert.equal(await verifyPassword('x', 's1$$'), false)
})

test('رمز تصادفی: طول ۱۲، بدون نویسهٔ گیج‌کننده، متفاوت', () => {
  const set = new Set()
  for (let i = 0; i < 200; i++) {
    const p = generatePassword()
    assert.match(p, /^[A-HJ-NP-Za-km-z2-9]{12}$/)
    set.add(p)
  }
  assert.ok(set.size > 195)
  assert.ok(MIN_PASSWORD >= 8)
})

test('دسترسی‌ها: فهرست یکتا، نقش‌های آماده معتبر، «مالک» جزو دسترسی‌های قابل‌اعطا نیست', () => {
  assert.equal(new Set(ALL_PERMISSIONS).size, ALL_PERMISSIONS.length)
  for (const r of ROLE_PRESETS) for (const p of r.perms) assert.ok(isPermission(p), `${r.id}:${p}`)
  assert.equal(isPermission('owner'), false)
  assert.equal(isPermission('staff'), false)
  assert.equal(isPermission('__proto__'), false)
  assert.equal(roleLabel('accountant'), 'حسابدار')
  assert.equal(roleLabel('custom', ' مسئول بسته‌بندی '), 'مسئول بسته‌بندی')
  assert.equal(roleLabel('nope'), 'همکار')
  // حسابدار جزئیات مالی را دارد ولی اجازهٔ تغییر کیف پول یا رد سفارش را ندارد
  const acc = ROLE_PRESETS.find((r) => r.id === 'accountant').perms
  assert.ok(acc.includes('user_finance') && !acc.includes('wallet') && !acc.includes('orders_reject'))
})

test('رمز: فاصله/خط جدید/نویسهٔ نامرئی ابتدا و انتها حذف می‌شود، فاصلهٔ وسط می‌ماند', async () => {
  const { cleanPassword, passwordVariants } = await import('../lib/clean-password.ts')
  assert.equal(cleanPassword('  Abc123xyz \n'), 'Abc123xyz')
  assert.equal(cleanPassword('\u200FAbc123xyz\u200B\u00A0'), 'Abc123xyz')
  assert.equal(cleanPassword('Abc 123 xyz'), 'Abc 123 xyz')
  assert.deepEqual(passwordVariants('Abc123xyz'), ['Abc123xyz'])
  assert.deepEqual(passwordVariants('Abc123xyz '), ['Abc123xyz', 'Abc123xyz '])
})

test('ورود: رمز ذخیره‌شدهٔ تمیز با ورودی دارای فاصله، و حساب قدیمی (ذخیره با فاصله) هر دو وارد می‌شوند', async () => {
  const { cleanPassword, passwordVariants } = await import('../lib/clean-password.ts')
  const ok = async (typed, hash) => (await Promise.all(passwordVariants(typed).map((v) => verifyPassword(v, hash)))).some(Boolean)
  const fresh = await hashPassword(cleanPassword(' Correct-Horse-9 '))
  assert.equal(await ok('Correct-Horse-9 ', fresh), true)
  assert.equal(await ok(' Correct-Horse-9', fresh), true)
  assert.equal(await ok('correct-horse-9', fresh), false)
  const legacy = await hashPassword('Legacy-Pass-1 ') // قبل از اصلاح با فاصله ذخیره شده بود
  assert.equal(await ok('Legacy-Pass-1 ', legacy), true)
  assert.equal(await ok('Legacy-Pass-1', legacy), false)
})
