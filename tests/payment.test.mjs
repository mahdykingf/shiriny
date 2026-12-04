import test from 'node:test'
import assert from 'node:assert/strict'
import { activePaymentMethods, parsePaymentMethod, planPayment, walletCovers } from '../lib/payment.ts'

test('فقط دو روش فعال است؛ «آنلاین» تا وقتی پرچمش خاموش است پذیرفته نمی‌شود', () => {
  assert.deepEqual(activePaymentMethods(), ['wallet', 'in_store'])
  assert.deepEqual(activePaymentMethods(false), ['wallet', 'in_store'])
  assert.equal(parsePaymentMethod('wallet'), 'wallet')
  assert.equal(parsePaymentMethod('in_store'), 'in_store')
  assert.equal(parsePaymentMethod('online'), null)
  assert.equal(parsePaymentMethod('fake'), null) // درگاه آزمایشی قدیمی
  assert.equal(parsePaymentMethod('simulated'), null)
  assert.equal(parsePaymentMethod(undefined), null)
  assert.equal(parsePaymentMethod({}), null)
  assert.equal(parsePaymentMethod('WALLET'), null)
})

test('پس از فعال‌شدن پرچم، online هم پذیرفته می‌شود (برای روز اتصال درگاه واقعی)', () => {
  assert.deepEqual(activePaymentMethods(true), ['wallet', 'in_store', 'online'])
  assert.equal(parsePaymentMethod('online', true), 'online')
})

test('کیف پول: کل مبلغ کسر می‌شود و مانده صفر است', () => {
  assert.deepEqual(planPayment('wallet', 950_000), { dueNow: 950_000, paid: 950_000, walletUsed: 950_000, remaining: 0 })
})

test('پرداخت در مغازه: چیزی کسر نمی‌شود و کل مبلغ مانده است', () => {
  assert.deepEqual(planPayment('in_store', 950_000), { dueNow: 950_000, paid: 0, walletUsed: 0, remaining: 950_000 })
})

test('کیک سفارشی (وقتی فعال شود): کیف پول فقط بیعانه را کسر می‌کند', () => {
  assert.deepEqual(planPayment('wallet', 1_000_000, 500_000), { dueNow: 500_000, paid: 500_000, walletUsed: 500_000, remaining: 500_000 })
  assert.deepEqual(planPayment('in_store', 1_000_000, 500_000), { dueNow: 500_000, paid: 0, walletUsed: 0, remaining: 1_000_000 })
})

test('پرداخت آنلاین (آینده): تا تأیید درگاه چیزی «پرداخت‌شده» حساب نمی‌شود', () => {
  assert.deepEqual(planPayment('online', 400_000), { dueNow: 400_000, paid: 0, walletUsed: 0, remaining: 400_000 })
})

test('ورودی‌های عجیب: مبلغ منفی/NaN/اعشاری و بیعانهٔ بیشتر از کل', () => {
  assert.deepEqual(planPayment('wallet', -5), { dueNow: 0, paid: 0, walletUsed: 0, remaining: 0 })
  assert.deepEqual(planPayment('wallet', NaN), { dueNow: 0, paid: 0, walletUsed: 0, remaining: 0 })
  assert.equal(planPayment('wallet', 100.4).paid, 100)
  assert.equal(planPayment('wallet', 100, 999).paid, 100) // سقف: کل مبلغ
  assert.equal(planPayment('wallet', 100, -1).paid, 0)
})

test('walletCovers: موجودی نامشخص یا ناکافی ⇒ false', () => {
  assert.equal(walletCovers(null, 1000), false)
  assert.equal(walletCovers(undefined, 1000), false)
  assert.equal(walletCovers(999, 1000), false)
  assert.equal(walletCovers(1000, 1000), true)
  assert.equal(walletCovers(5000, 1000), true)
  assert.equal(walletCovers(5000, 0), false)
  assert.equal(walletCovers(NaN, 1), false)
})
