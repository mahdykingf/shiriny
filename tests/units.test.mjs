import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUnit, unitText, unitPriceHint } from '../lib/units.ts'

test('cleanUnit: بدون مقدار یا ورودی نامعتبر ⇒ هیچ واحدی ذخیره نمی‌شود', () => {
  assert.deepEqual(cleanUnit('none', 3), {})
  assert.deepEqual(cleanUnit(undefined, 1), {})
  assert.deepEqual(cleanUnit('kg', ''), {})
  assert.deepEqual(cleanUnit('kg', -2), {})
  assert.deepEqual(cleanUnit('count', 'abc'), {})
  assert.deepEqual(cleanUnit('box', 5), {})
})

test('cleanUnit: کیلو اعشاری و تعداد صحیح با سقف', () => {
  assert.deepEqual(cleanUnit('kg', '0.5'), { unit: 'kg', unitValue: 0.5 })
  assert.deepEqual(cleanUnit('kg', 1.23456), { unit: 'kg', unitValue: 1.235 })
  assert.deepEqual(cleanUnit('kg', 99999), { unit: 'kg', unitValue: 1000 })
  assert.deepEqual(cleanUnit('count', 8.9), { unit: 'count', unitValue: 8 })
  assert.deepEqual(cleanUnit('count', 0.4), {}) // کمتر از ۱ عدد معتبر نیست
})

test('unitText: فقط وقتی واحد و مقدار هر دو ثبت شده‌اند', () => {
  assert.equal(unitText({}), null)
  assert.equal(unitText({ unit: 'none' }), null)
  assert.equal(unitText({ unit: 'kg' }), null)
  assert.equal(unitText({ unit: 'kg', unitValue: 0.5 }), 'نیم کیلو')
  assert.equal(unitText({ unit: 'kg', unitValue: 2 }).endsWith('کیلو'), true)
  assert.equal(unitText({ unit: 'count', unitValue: 8 }).endsWith('عدد'), true)
  assert.equal(unitPriceHint({ unit: 'kg', unitValue: 1 }).startsWith('هر'), true)
  assert.equal(unitPriceHint({}), null)
})
