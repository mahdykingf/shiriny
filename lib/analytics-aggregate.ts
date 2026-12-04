// تجمیع خالص (بدون دیتابیس) روزانه ⇒ هفتگی (شنبه تا جمعه) ⇒ ماهانه (ماه شمسی). هم‌تراز با تقویم کاری ایران و قابل‌تست.
import { addDays, diffDays, weekdayOf, type Ymd } from './delivery'
import type { Period, SeriesPoint } from './analytics-types'

export type DailyRow = {
  d: Ymd
  orders: number
  revenue: number
  collected: number
  subtotal: number
  pointsDiscount: number
  courier: number
  overweight: number
  adminDiscount: number
  outstanding: number
}

const jalaliKeyFmt = new Intl.DateTimeFormat('en-u-ca-persian', { timeZone: 'UTC', year: 'numeric', month: 'numeric' })
const jalaliLabelFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'UTC', year: 'numeric', month: 'long' })
const noon = (ymd: Ymd) => new Date(`${ymd}T12:00:00Z`)

/** کلید ماه شمسی، مثلاً '1405-08' (مرتب‌شدنی) و برچسب فارسی «آبان ۱۴۰۵» */
export function jalaliMonth(ymd: Ymd): { key: string; label: string } {
  let y = '', m = ''
  for (const p of jalaliKeyFmt.formatToParts(noon(ymd))) {
    if (p.type === 'year' || (p.type as string) === 'relatedYear') y = p.value
    if (p.type === 'month') m = p.value
  }
  let ly = '', lm = ''
  for (const p of jalaliLabelFmt.formatToParts(noon(ymd))) {
    if (p.type === 'year' || (p.type as string) === 'relatedYear') ly = p.value
    if (p.type === 'month') lm = p.value
  }
  return { key: `${y}-${m.padStart(2, '0')}`, label: `${lm} ${ly}` }
}

/** شروع هفتهٔ کاری ایران: شنبه */
export function weekStart(ymd: Ymd): Ymd {
  const offset = (weekdayOf(ymd) + 1) % 7 // شنبه=۰ … جمعه=۶
  return addDays(ymd, -offset)
}

const sum = <T,>(rows: T[], pick: (r: T) => number) => rows.reduce((s, r) => s + pick(r), 0)

export function periodOf(rows: DailyRow[]): Period {
  const orders = sum(rows, (r) => r.orders)
  const revenue = sum(rows, (r) => r.revenue)
  return { revenue, collected: sum(rows, (r) => r.collected), orders, aov: orders > 0 ? Math.round(revenue / orders) : 0 }
}

export function buildRevenue(rows: DailyRow[], today: Ymd) {
  const byDay = new Map(rows.map((r) => [r.d, r]))
  const wk0 = weekStart(today)
  const mk0 = jalaliMonth(today).key

  const periodToday = periodOf(rows.filter((r) => r.d === today))
  const periodWeek = periodOf(rows.filter((r) => weekStart(r.d) === wk0))
  const periodMonth = periodOf(rows.filter((r) => jalaliMonth(r.d).key === mk0))

  const daily: SeriesPoint[] = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(today, i - 29)
    const r = byDay.get(d)
    return { key: d, label: d, revenue: r?.revenue ?? 0, orders: r?.orders ?? 0 }
  })

  const weekly: SeriesPoint[] = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(wk0, (i - 11) * 7)
    const inWeek = rows.filter((r) => weekStart(r.d) === start)
    return { key: start, label: start, revenue: sum(inWeek, (r) => r.revenue), orders: sum(inWeek, (r) => r.orders) }
  })

  const months: { key: string; label: string }[] = []
  for (let i = 0; i < 12 * 32 && months.length < 12; i++) {
    const m = jalaliMonth(addDays(today, -i))
    if (!months.some((x) => x.key === m.key)) months.push(m)
  }
  const monthly: SeriesPoint[] = months.reverse().map((m) => {
    const inMonth = rows.filter((r) => jalaliMonth(r.d).key === m.key)
    return { key: m.key, label: m.label, revenue: sum(inMonth, (r) => r.revenue), orders: sum(inMonth, (r) => r.orders) }
  })

  return { today: periodToday, week: periodWeek, month: periodMonth, daily, weekly, monthly }
}

/** ریز تسویه برای بازهٔ انتخابی (آخرین `days` روز، شامل امروز) */
export function buildLedger(rows: DailyRow[], today: Ymd, days: number) {
  const inRange = rows.filter((r) => diffDays(r.d, today) < days && diffDays(r.d, today) >= 0)
  return {
    subtotal: sum(inRange, (r) => r.subtotal),
    pointsDiscount: sum(inRange, (r) => r.pointsDiscount),
    adminDiscount: sum(inRange, (r) => r.adminDiscount),
    courier: sum(inRange, (r) => r.courier),
    overweight: sum(inRange, (r) => r.overweight),
    revenue: sum(inRange, (r) => r.revenue),
    collected: sum(inRange, (r) => r.collected),
    outstanding: sum(inRange, (r) => r.outstanding),
  }
}
