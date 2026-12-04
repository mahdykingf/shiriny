import test from 'node:test'
import assert from 'node:assert/strict'
import { jalaliMonthLength, jalaliToYmd, jalaliWeekdayIndex, toGregorian, toJalali, ymdToJalali } from '../lib/jalali.ts'

test('تاریخ‌های مرجع شمسی', () => {
  assert.deepEqual(ymdToJalali('2026-03-21'), { jy: 1405, jm: 1, jd: 1 })
  assert.deepEqual(ymdToJalali('2026-11-23'), { jy: 1405, jm: 9, jd: 2 })
  assert.deepEqual(ymdToJalali('2025-03-20'), { jy: 1403, jm: 12, jd: 30 }) // سال کبیسه
  assert.equal(jalaliToYmd(1405, 1, 1), '2026-03-21')
})

test('رفت‌وبرگشت و هم‌خوانی با تقویم شمسی Intl روی ۳۰ هزار روز', () => {
  for (let i = 0; i < 30000; i++) {
    const dt = new Date(Date.UTC(1990, 0, 1) + i * 86400000)
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate()
    const j = toJalali(y, m, d)
    const g = toGregorian(j.jy, j.jm, j.jd)
    assert.deepEqual([g.gy, g.gm, g.gd], [y, m, d])
    assert.ok(j.jd >= 1 && j.jd <= jalaliMonthLength(j.jy, j.jm))
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(dt).map((p) => [p.type, p.value]))
    assert.equal(String(j.jm), parts.month)
    assert.equal(String(j.jd), parts.day)
  }
})

test('روز هفته: شنبه = ۰ … جمعه = ۶', () => {
  assert.equal(jalaliWeekdayIndex(1405, 9, 2), 2) // دوشنبه ۲ آذر ۱۴۰۵ (۲۰۲۶-۱۱-۲۳)
  assert.equal(jalaliWeekdayIndex(1405, 1, 1), 0) // ۱ فروردین ۱۴۰۵ = ۲۰۲۶-۰۳-۲۱ = شنبه
})
