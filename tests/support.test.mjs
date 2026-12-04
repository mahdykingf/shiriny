import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeTicketCode } from '../lib/support.ts'
import { cleanBody, cleanLine, cleanPhone, hashToken, isMobile, newTicketCode } from '../lib/support-core.ts'

test('کد تیکت: ساخت و نرمال‌سازی', () => {
  for (let i = 0; i < 200; i++) assert.match(newTicketCode(), /^TK-[A-HJKMNP-Z2-9]{6}$/)
  assert.equal(normalizeTicketCode('tk 7kq2m9'), 'TK-7KQ2M9')
  assert.equal(normalizeTicketCode('7kq2m9'), 'TK-7KQ2M9')
  assert.equal(normalizeTicketCode('TK-12'), null)
})

test('موبایل با ارقام فارسی', () => {
  assert.equal(cleanPhone('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789')
  assert.ok(isMobile('09123456789'))
  assert.ok(!isMobile('9123456789'))
})

test('پاک‌سازی متن پیام: بیدی/کنترلی حذف، خط جدید حفظ، سقف طول', () => {
  assert.equal(cleanBody('سلام‮ hi\u0000\r\n\n\n\nبعدی', 100), 'سلام hi\n\nبعدی')
  assert.equal(cleanLine('الف\nب', 10), 'الف ب')
  assert.equal(cleanBody('x'.repeat(50), 10).length, 10)
  assert.equal(cleanBody(42, 10), '')
})

test('هش توکن پایدار و غیرقابل‌برگشت', () => {
  assert.equal(hashToken('abc'), hashToken('abc'))
  assert.notEqual(hashToken('abc'), 'abc')
  assert.equal(hashToken('abc').length, 64)
})
