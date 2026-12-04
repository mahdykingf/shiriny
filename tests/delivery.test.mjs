import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarDays, checkDeliveryDate, earliestDelivery, sameDayOpen } from '../lib/delivery.ts'

// ساعت‌ها به وقت تهران (UTC+3:30 ثابت از ۱۴۰۴): 2026-11-22 یکشنبه، 2026-11-27 جمعه
const at = (iso) => new Date(iso)
const SUN_10 = at('2026-11-22T10:00:00+03:30')
const SUN_18 = at('2026-11-22T18:00:00+03:30')
const THU_10 = at('2026-11-26T10:00:00+03:30')

test('شیرینی: همان روز تا پیش از مهلت مجاز، بعد از آن نه', () => {
  assert.equal(sameDayOpen(SUN_10), true)
  assert.equal(sameDayOpen(SUN_18), false)
  assert.deepEqual(checkDeliveryDate('2026-11-22', { leadTime: false, now: SUN_10 }), { ok: true })
  const late = checkDeliveryDate('2026-11-22', { leadTime: false, now: SUN_18 })
  assert.equal(late.ok, false)
  assert.equal(late.reason, 'same_day_cutoff')
})

test('کیک: تحویل همان روز ممنوع، فردا مجاز', () => {
  const same = checkDeliveryDate('2026-11-22', { leadTime: true, now: SUN_10 })
  assert.equal(same.ok, false)
  assert.equal(same.reason, 'cake_lead_time')
  assert.equal(checkDeliveryDate('2026-11-23', { leadTime: true, now: SUN_10 }).ok, true)
})

test('جمعه تعطیل است و زودترین تاریخ کیک در پنجشنبه شنبه می‌شود', () => {
  assert.equal(checkDeliveryDate('2026-11-27', { leadTime: false, now: SUN_10 }).reason, 'closed')
  assert.equal(earliestDelivery(true, THU_10), '2026-11-28')
  assert.equal(earliestDelivery(false, THU_10), '2026-11-26')
})

test('تاریخ نامعتبر، گذشته و خیلی دور رد می‌شود', () => {
  assert.equal(checkDeliveryDate('2026-02-30', { leadTime: false, now: SUN_10 }).reason, 'format')
  assert.equal(checkDeliveryDate('2026-11-20', { leadTime: false, now: SUN_10 }).reason, 'past')
  assert.equal(checkDeliveryDate('2027-06-01', { leadTime: false, now: SUN_10 }).reason, 'too_far')
})

test('تقویم دقیقاً یک روزِ «زودترین» دارد', () => {
  const days = calendarDays({ leadTime: true, now: SUN_10 })
  assert.equal(days.filter((d) => d.isEarliest).length, 1)
  assert.equal(days[0].disabled, true) // امروز برای کیک بسته است
})
