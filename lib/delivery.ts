// قوانین زمان تحویل — «یک منبع حقیقت» برای مرورگر (تقویم تحویل) و سرور (POST /api/orders).
// توابع خالص و بدون وابستگی به محیط‌اند؛ `now` همیشه قابل تزریق است (تست‌پذیر).
//
//  • شیرینی/کوکی/کاپ‌کیک/دسر/لوازم جشن: امکان تحویل همان روز، مشروط به اینکه سفارش پیش از «آخرین ساعت پذیرش همان‌روزی» ثبت شود.
//  • کیک (دستهٔ «cakes» و هر کیک سفارشی استودیو): حداقل «یک روز کاری» فاصله؛ تحویل همان روز ممنوع است.
//  • جمعه تعطیل است؛ «روز کاری» یعنی روزی که کارگاه باز است.
//  • همهٔ محاسبات به وقت تهران است (نه ساعت دستگاه کاربر یا سرور).
import type { CategoryId } from './types'

export const TEHRAN_TZ = 'Asia/Tehran'

export const WORKSHOP = {
  /** ساعت شروع و پایان کار کارگاه (۰–۲۳) */
  openHour: 9,
  closeHour: 21,
  /** سفارش تحویل همان‌روز فقط تا این ساعت پذیرفته می‌شود (حداقل چند ساعت برای آماده‌سازی و ارسال تا پایان کار) */
  sameDayCutoffHour: 17,
  /** روزهای تعطیل هفته به شیوهٔ JS: ۰ = یکشنبه … ۵ = جمعه */
  closedWeekdays: [5] as readonly number[],
  maxAheadDays: 45,
} as const

export type Ymd = string // 'YYYY-MM-DD' بر پایهٔ تقویم تهران

export type DeliveryRejection = 'format' | 'past' | 'too_far' | 'closed' | 'cake_lead_time' | 'same_day_cutoff'

export type DeliveryCheck = { ok: true } | { ok: false; reason: DeliveryRejection; message: string }

export const DELIVERY_MESSAGES: Record<DeliveryRejection, string> = {
  format: 'تاریخ تحویل نامعتبر است.',
  past: 'تاریخ تحویل نمی‌تواند در گذشته باشد.',
  too_far: 'تاریخ تحویل خیلی دور است.',
  closed: 'جمعه‌ها کارگاه تعطیل است؛ روز دیگری انتخاب کنید.',
  cake_lead_time: 'کیک حداقل یک روز کاری زمان پخت نیاز دارد؛ تحویل همان روز ممکن نیست.',
  same_day_cutoff: `مهلت سفارش تحویل همان‌روز (ساعت ${WORKSHOP.sameDayCutoffHour}) گذشته است؛ زودترین روز کاری بعد را انتخاب کنید.`,
}

/** آیا سبد/سفارش «کیک» دارد؟ (دستهٔ cakes یا کیک سفارشی) */
export function orderNeedsLeadTime(input: { kind: 'standard' | 'custom'; categories: Iterable<CategoryId> }): boolean {
  if (input.kind === 'custom') return true
  for (const c of input.categories) if (c === 'cakes') return true
  return false
}

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TEHRAN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** تاریخ (YYYY-MM-DD) و ساعت فعلی به وقت تهران */
export function tehranNow(now: Date = new Date()): { ymd: Ymd; hour: number; minute: number } {
  const p: Record<string, string> = {}
  for (const x of partsFmt.formatToParts(now)) p[x.type] = x.value
  return { ymd: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, minute: Number(p.minute) }
}

const utcNoon = (ymd: Ymd) => new Date(`${ymd}T12:00:00Z`)

export function isYmd(v: unknown): v is Ymd {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = utcNoon(v)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

export function addDays(ymd: Ymd, n: number): Ymd {
  const d = utcNoon(ymd)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const diffDays = (a: Ymd, b: Ymd) => Math.round((utcNoon(b).getTime() - utcNoon(a).getTime()) / 86_400_000)
export const weekdayOf = (ymd: Ymd) => utcNoon(ymd).getUTCDay()
export const isBusinessDay = (ymd: Ymd) => !WORKSHOP.closedWeekdays.includes(weekdayOf(ymd))

/** تاریخ ذخیره‌شده روی سفارش: ظهر UTC همان روز (در هر منطقهٔ زمانی همان روز نمایش داده می‌شود). */
export const deliveryIso = (ymd: Ymd) => `${ymd}T12:00:00.000Z`

/** نخستین روز کاریِ «بعد از» امروز */
export function nextBusinessDay(from: Ymd): Ymd {
  let d = addDays(from, 1)
  for (let i = 0; i < 7 && !isBusinessDay(d); i++) d = addDays(d, 1)
  return d
}

/** آیا هنوز می‌شود سفارشِ تحویل همان‌روز ثبت کرد؟ (امروز روز کاری و پیش از مهلت) */
export function sameDayOpen(now: Date = new Date()): boolean {
  const t = tehranNow(now)
  return isBusinessDay(t.ymd) && t.hour < WORKSHOP.sameDayCutoffHour
}

/** زودترین تاریخ ممکن برای تحویل */
export function earliestDelivery(leadTime: boolean, now: Date = new Date()): Ymd {
  const today = tehranNow(now).ymd
  if (!leadTime && sameDayOpen(now)) return today
  return nextBusinessDay(today)
}

/** اعتبارسنجی یک تاریخ تحویل (همان تابع در مرورگر و سرور). */
export function checkDeliveryDate(ymd: string, opts: { leadTime: boolean; now?: Date }): DeliveryCheck {
  const now = opts.now ?? new Date()
  const bad = (reason: DeliveryRejection): DeliveryCheck => ({ ok: false, reason, message: DELIVERY_MESSAGES[reason] })
  if (!isYmd(ymd)) return bad('format')
  const today = tehranNow(now).ymd
  const ahead = diffDays(today, ymd)
  if (ahead < 0) return bad('past')
  if (ahead > WORKSHOP.maxAheadDays) return bad('too_far')
  if (!isBusinessDay(ymd)) return bad('closed')
  if (ahead === 0) {
    if (opts.leadTime) return bad('cake_lead_time')
    return sameDayOpen(now) ? { ok: true } : bad('same_day_cutoff')
  }
  // کیک: حداقل یک روز کاری (فردا یا نخستین روز کاری بعد). برای ahead ≥ 1 و روز کاری، شرط برقرار است.
  return { ok: true }
}

export type CalendarDay = { ymd: Ymd; disabled: boolean; reason?: DeliveryRejection; isEarliest: boolean }

/** روزهای تقویم انتخاب تحویل: از «امروز» شروع می‌شود تا کاربر دلیل غیرفعال بودنِ امروز برای کیک را ببیند. */
export function calendarDays(opts: { leadTime: boolean; count?: number; now?: Date }): CalendarDay[] {
  const now = opts.now ?? new Date()
  const today = tehranNow(now).ymd
  const earliest = earliestDelivery(opts.leadTime, now)
  return Array.from({ length: opts.count ?? 16 }, (_, i) => {
    const ymd = addDays(today, i)
    const r = checkDeliveryDate(ymd, { leadTime: opts.leadTime, now })
    return { ymd, disabled: !r.ok, reason: r.ok ? undefined : r.reason, isEarliest: ymd === earliest }
  })
}
