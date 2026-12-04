import test from 'node:test'
import assert from 'node:assert/strict'
import { generateHandoverCode } from '../lib/codes.ts'

test('کد تحویل همیشه ۶ رقمی و عددی است', () => {
  for (let i = 0; i < 2000; i++) {
    const c = generateHandoverCode()
    assert.match(c, /^[1-9]\d{5}$/)
  }
})

test('کد تحویل تکراری نیست (نمونه‌گیری)', () => {
  const set = new Set(Array.from({ length: 300 }, generateHandoverCode))
  assert.ok(set.size > 280)
})
