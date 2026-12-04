import test from 'node:test'
import assert from 'node:assert/strict'
import { calcDeposit, DEPOSIT_PERCENT, MIN_ORDER } from '../lib/seed.ts'
import { applySettlement, buildInvoice } from '../lib/settlement.ts'

test('بیعانه دقیقاً ۵۰٪ است', () => {
  assert.equal(DEPOSIT_PERCENT, 50)
  assert.equal(calcDeposit(1_000_000), 500_000)
  assert.equal(calcDeposit(2_400_000), 1_200_000)
  assert.equal(calcDeposit(MIN_ORDER), 200_000)
})

test('مبلغ فرد: بیعانه + مانده همیشه برابر کل است (گرد به بالا)', () => {
  for (const total of [400_001, 1_234_567, 999_999, 3, 1]) {
    const d = calcDeposit(total)
    assert.equal(d, Math.ceil(total / 2))
    assert.equal(d + (total - d), total)
    assert.ok(total - d >= 0)
  }
})

test('ورودی‌های غیرعادی', () => {
  assert.equal(calcDeposit(0), 0)
  assert.equal(calcDeposit(-5), 0)
  assert.equal(calcDeposit(NaN), 0)
})

const order = (total) => ({
  id: 'o1', code: 'SH-AAAA-BBBB', createdAt: '2026-11-28T00:00:00Z', kind: 'custom',
  items: [{ name: 'کیک سفارشی استودیو', qty: 1, price: total }],
  subtotal: total, discount: 0, total, paidOnline: calcDeposit(total), remaining: total - calcDeposit(total), finalBalanceSet: false,
  status: 'pending', delivery: { method: 'delivery', date: '2026-12-01T09:00:00Z', address: 'اراک، خیابان نمونه' },
  customer: { name: 'تست', phone: '09120000000' }, pointsEarned: 0,
})

test('پیک و اضافه‌وزن به «مانده» اضافه می‌شود و بیعانهٔ پرداخت‌شده تغییر نمی‌کند', () => {
  const o = order(2_000_000)
  assert.equal(o.paidOnline, 1_000_000)
  const s = applySettlement(o, { courier: 80_000, overweight: 120_000, adminDiscount: 0 })
  assert.equal(s.paidOnline, 1_000_000)
  assert.equal(s.total, 2_200_000)
  assert.equal(s.remaining, 1_200_000)
  const rows = buildInvoice(s)
  assert.equal(rows.find((r) => r.key === 'due').amount, 1_200_000)
  assert.equal(rows.find((r) => r.key === 'paid').amount, -1_000_000)
})

test('تخفیف مدیر بیشتر از مانده ⇒ مبلغ قابل بازگشت (نه مانده منفی)', () => {
  const s = applySettlement(order(1_000_000), { courier: 0, overweight: 0, adminDiscount: 700_000 })
  assert.equal(s.remaining, 0)
  assert.equal(s.refundDue, 200_000)
})
