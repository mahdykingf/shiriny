import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_WHEEL, cleanWheelConfig, maskName, maskPhone, pickWeighted, totalWeight } from '../lib/lucky.ts'

const P = (id, weight) => ({ id, label: id, kind: 'none', value: 0, weight, color: '#e9d8c4' })

test('pickWeighted: هر عدد در بازهٔ وزن‌ها به جایزهٔ درست می‌رسد', () => {
  const prizes = [P('a', 2), P('b', 0), P('c', 3)]
  assert.equal(totalWeight(prizes), 5)
  const hits = [0, 1, 2, 3, 4].map((n) => pickWeighted(prizes, n))
  assert.deepEqual(hits, [0, 0, 2, 2, 2]) // جایزهٔ با وزن صفر هرگز انتخاب نمی‌شود
})

test('pickWeighted: توزیع تقریباً متناسب با وزن است', () => {
  const prizes = [P('a', 1), P('b', 3)]
  const counts = [0, 0]
  for (let i = 0; i < 4000; i++) counts[pickWeighted(prizes, Math.floor(Math.random() * 4))]++
  assert.ok(counts[1] > counts[0] * 2, JSON.stringify(counts))
})

test('cleanWheelConfig: تنظیمات پیش‌فرض معتبر است و ورودی‌های بد رد می‌شوند', () => {
  assert.equal(cleanWheelConfig(DEFAULT_WHEEL).ok, true)
  assert.equal(cleanWheelConfig(null).ok, false)
  assert.equal(cleanWheelConfig({ ...DEFAULT_WHEEL, prizes: [P('a', 1)] }).ok, false) // کمتر از ۲ جایزه
  assert.equal(cleanWheelConfig({ ...DEFAULT_WHEEL, prizes: [P('a', 0), P('b', 0)] }).ok, false) // همه وزن صفر
  assert.equal(cleanWheelConfig({ ...DEFAULT_WHEEL, prizes: [P('a', 1), P('a', 1)] }).ok, false) // شناسهٔ تکراری
})

test('cleanWheelConfig: درصد و مبلغ به بازهٔ مجاز محدود می‌شوند', () => {
  const r = cleanWheelConfig({
    ...DEFAULT_WHEEL,
    prizes: [
      { id: 'x', label: 'درصد', kind: 'percent', value: 999, weight: 5, color: 'نامعتبر' },
      { id: 'y', label: 'مبلغ', kind: 'amount', value: 5, weight: 5, color: '#112233' },
    ],
  })
  assert.equal(r.ok, true)
  assert.equal(r.config.prizes[0].value, 50)
  assert.equal(r.config.prizes[0].color, '#e9d8c4')
  assert.equal(r.config.prizes[1].value, 1000)
})

test('نقاب‌گذاری شماره و نام برای نمایش عمومی', () => {
  assert.equal(maskPhone('09123456789'), '0912***6789')
  assert.equal(maskName('علی رضایی'), 'علی ر.')
  assert.equal(maskName('  سارا '), 'سارا')
  assert.equal(maskName(''), 'کاربر')
})
