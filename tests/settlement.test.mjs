import test from 'node:test'
import assert from 'node:assert/strict'
import { SettlementError, applySettlement, buildInvoice, parseSettlementInput, settlementTotal } from '../lib/settlement.ts'

const order = {
  id: 'o1',
  items: [{ name: 'کیک', qty: 2, price: 500_000 }],
  subtotal: 1_000_000,
  discount: 50_000,
  promoDiscount: 0,
  paidOnline: 500_000,
  total: 950_000,
  remaining: 450_000,
  delivery: { method: 'delivery' },
}

test('مبلغ نهایی = جمع − تخفیف‌ها + پیک + اضافه‌وزن − تخفیف مدیر', () => {
  assert.equal(settlementTotal(order, { courier: 80_000, overweight: 20_000, adminDiscount: 30_000 }), 1_020_000)
})

test('مانده و بازگشت وجه درست محاسبه می‌شود', () => {
  const a = applySettlement(order, { courier: 80_000, overweight: 0, adminDiscount: 0 }, new Date('2026-01-01T00:00:00Z'))
  assert.equal(a.total, 1_030_000)
  assert.equal(a.remaining, 530_000)
  assert.equal(a.refundDue, undefined)
  const b = applySettlement(order, { courier: 0, overweight: 0, adminDiscount: 600_000 }, new Date('2026-01-01T00:00:00Z'))
  assert.equal(b.remaining, 0)
  assert.equal(b.refundDue, 150_000)
})

test('ورودی نامعتبر و تخفیف بیش از مبلغ رد می‌شود', () => {
  assert.throws(() => parseSettlementInput({ courier: -1 }), SettlementError)
  assert.throws(() => parseSettlementInput(null), SettlementError)
  assert.throws(() => applySettlement(order, { courier: 0, overweight: 0, adminDiscount: 2_000_000 }), SettlementError)
  assert.throws(() => applySettlement({ ...order, delivery: { method: 'pickup' } }, { courier: 1, overweight: 0, adminDiscount: 0 }), SettlementError)
})

test('ردیف‌های فاکتور شامل جمع کل و مانده است', () => {
  const rows = buildInvoice(applySettlement(order, { courier: 80_000, overweight: 0, adminDiscount: 0 }))
  assert.ok(rows.some((r) => r.key === 'total' && r.amount === 1_030_000))
  assert.ok(rows.some((r) => r.key === 'due' && r.amount === 530_000))
})
