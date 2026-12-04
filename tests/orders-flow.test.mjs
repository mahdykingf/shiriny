// جریان کامل ثبت سفارش با هر دو روش پرداخت (کیف پول / پرداخت در مغازه) روی دیتابیس جعلی.
// کد واقعی lib/orders-server.ts با esbuild باندل می‌شود و فقط ./db با دیتابیس جعلی عوض می‌شود.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { earliestDelivery } from '../lib/delivery.ts'
import { fakeState, resetFakeDb } from './helpers/fake-db.mjs'

let esbuild
try {
  esbuild = await import('esbuild')
} catch {
  /* esbuild نصب نیست؛ تست‌ها رد می‌شوند */
}
const skip = !esbuild && 'esbuild نصب نیست (pnpm add -D esbuild)'

const here = path.dirname(fileURLToPath(import.meta.url))
const fakeDb = path.join(here, 'helpers', 'fake-db.mjs')

async function load(env = {}) {
  Object.assign(process.env, env)
  const out = path.join(os.tmpdir(), `orders-flow-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`)
  await esbuild.build({
    entryPoints: [path.join(here, '..', 'lib', 'orders-server.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
    plugins: [{ name: 'fake-db', setup: (b) => b.onResolve({ filter: /\/db$/ }, () => ({ path: fakeDb })) }],
  })
  return import(pathToFileURL(out).href)
}

const PHONE = '09123456789'
const PRODUCT = { id: 'p1', name: 'شیرینی تر', category: 'pastries', price: 500_000, stock: 5, image: '/x.webp', description: '' }
const body = (over = {}) => ({
  kind: 'standard',
  lines: [{ productId: 'p1', qty: 1 }],
  customer: { name: 'علی', phone: PHONE },
  delivery: { method: 'pickup', date: earliestDelivery(false) },
  consent: { terms: true },
  paymentMethod: 'in_store',
  ...over,
})

test('پرداخت در مغازه: سفارش ثبت می‌شود، موجودی انبار کم می‌شود، از کیف پول چیزی کسر نمی‌شود', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT], wallets: { [PHONE]: 1_000_000 } })
  const o = await createOrder(parseOrderInput(body({ lines: [{ productId: 'p1', qty: 2 }] })))
  assert.equal(o.paymentMethod, 'in_store')
  assert.equal(o.total, 1_000_000)
  assert.equal(o.paidOnline, 0)
  assert.equal(o.remaining, 1_000_000)
  assert.equal(o.walletUsed, undefined)
  assert.equal(o.status, 'pending')
  const s = fakeState()
  assert.equal(s.products.get('p1').stock, 3)
  assert.equal(s.wallets.get(PHONE), 1_000_000)
  assert.equal(s.ledger.length, 0)
  assert.equal(s.orders.length, 1)
})

test('کیف پول: کل مبلغ دقیق کسر می‌شود، مانده صفر، موجودی انبار کم می‌شود', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT], wallets: { [PHONE]: 1_200_000 } })
  const o = await createOrder(parseOrderInput(body({ paymentMethod: 'wallet', lines: [{ productId: 'p1', qty: 2 }] })))
  assert.equal(o.paymentMethod, 'wallet')
  assert.equal(o.paidOnline, 1_000_000)
  assert.equal(o.walletUsed, 1_000_000)
  assert.equal(o.remaining, 0)
  const s = fakeState()
  assert.equal(s.wallets.get(PHONE), 200_000)
  assert.equal(s.products.get('p1').stock, 3)
  assert.deepEqual(s.ledger.map((l) => [l.delta, l.reason, l.ref]), [[-1_000_000, 'order_payment', o.id]])
})

test('کیف پول: موجودی دقیقاً برابر مبلغ ⇒ موجودی صفر می‌شود و سفارش ثبت می‌شود', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT], wallets: { [PHONE]: 500_000 } })
  const o = await createOrder(parseOrderInput(body({ paymentMethod: 'wallet' })))
  assert.equal(o.walletUsed, 500_000)
  assert.equal(fakeState().wallets.get(PHONE), 0)
})

test('کیف پول: موجودی کم ⇒ ۴۰۹، هیچ سفارشی ثبت نمی‌شود، انبار و کیف پول دست‌نخورده', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT], wallets: { [PHONE]: 499_999 } })
  await assert.rejects(createOrder(parseOrderInput(body({ paymentMethod: 'wallet' }))), (e) => e.status === 409 && /کیف پول/.test(e.message))
  const s = fakeState()
  assert.equal(s.orders.length, 0)
  assert.equal(s.products.get('p1').stock, 5)
  assert.equal(s.wallets.get(PHONE), 499_999)
  assert.equal(s.ledger.length, 0)
})

test('کیف پول: مشتری بدون کیف پول (۰ تومان) ⇒ ۴۰۹', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT] })
  await assert.rejects(createOrder(parseOrderInput(body({ paymentMethod: 'wallet' }))), (e) => e.status === 409)
  assert.equal(fakeState().orders.length, 0)
})

test('تمام‌شدن موجودی انبار: هر دو روش رد می‌شوند و پولی کسر نمی‌شود', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  for (const paymentMethod of ['wallet', 'in_store']) {
    resetFakeDb({ products: [{ ...PRODUCT, stock: 1 }], wallets: { [PHONE]: 5_000_000 } })
    await assert.rejects(createOrder(parseOrderInput(body({ paymentMethod, lines: [{ productId: 'p1', qty: 2 }] }))), (e) => e.status === 409)
    assert.equal(fakeState().wallets.get(PHONE), 5_000_000)
    assert.equal(fakeState().products.get('p1').stock, 1)
  }
})

test('ارسال دوباره با همان requestId: سفارش تکراری نمی‌سازد و کیف پول فقط یک‌بار کسر می‌شود', { skip }, async () => {
  const { createOrder, parseOrderInput } = await load()
  resetFakeDb({ products: [PRODUCT], wallets: { [PHONE]: 2_000_000 } })
  const requestId = 'req-' + 'a'.repeat(20)
  const a = await createOrder(parseOrderInput(body({ paymentMethod: 'wallet', requestId })))
  const b = await createOrder(parseOrderInput(body({ paymentMethod: 'wallet', requestId })))
  assert.equal(a.id, b.id)
  assert.equal(fakeState().orders.length, 1)
  assert.equal(fakeState().wallets.get(PHONE), 1_500_000)
  assert.equal(fakeState().products.get('p1').stock, 4)
})

test('روش پرداخت الزامی است؛ درگاه آزمایشی/ناشناس/آنلاین پذیرفته نمی‌شود', { skip }, async () => {
  const { parseOrderInput } = await load()
  for (const bad of [undefined, '', 'online', 'fake', 'simulated', 'gateway', 'wallet ', 1, null]) {
    assert.throws(() => parseOrderInput(body({ paymentMethod: bad })), (e) => e.status === 400, `باید رد شود: ${String(bad)}`)
  }
  // فیلد قدیمی walletUsed هیچ اثری ندارد
  const ok = parseOrderInput(body({ walletUsed: 999_999_999 }))
  assert.equal(ok.paymentMethod, 'in_store')
  assert.equal('walletUsed' in ok, false)
})

test('کیک سفارشی تا وقتی «بزودی» است سمت سرور هم رد می‌شود (۴۰۳)', { skip }, async () => {
  const { parseOrderInput } = await load({ NEXT_PUBLIC_CUSTOM_CAKE_ENABLED: '' })
  for (const paymentMethod of ['wallet', 'in_store']) {
    assert.throws(
      () => parseOrderInput(body({ kind: 'custom', lines: undefined, design: { base: 'b', layers: 'l', filling: 'f', frosting: 'fr', drip: 'd' }, paymentMethod })),
      (e) => e.status === 403 && /بزودی/.test(e.message),
    )
  }
})

test('فیلد شهر دیگر لازم نیست: سفارش بدون شهر پذیرفته می‌شود و شهرِ ارسالی نادیده گرفته می‌شود', { skip }, async () => {
  const { parseOrderInput } = await load()
  const a = parseOrderInput(body())
  assert.equal(a.customer.name, 'علی')
  assert.equal(a.customer.phone, PHONE)
  assert.equal('city' in a.customer, false)
  // کلاینت قدیمی که هنوز city می‌فرستد نباید خطا بگیرد یا مقدار آن ذخیره شود
  const b = parseOrderInput(body({ customer: { name: 'علی', phone: PHONE, city: 'تهران' } }))
  assert.equal('city' in b.customer, false)
})
