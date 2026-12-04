'use client'

import { useEffect, useMemo } from 'react'
import { CalendarClock, Lock } from 'lucide-react'
import { useMounted } from '@/lib/use-mounted'
import { persianDate, toFa } from '@/lib/format'
import { DELIVERY_MESSAGES, WORKSHOP, calendarDays, deliveryIso, earliestDelivery, sameDayOpen } from '@/lib/delivery'
import { cn } from '@/lib/utils'

const fmt = (ymd: string, o: Intl.DateTimeFormatOptions) => persianDate(deliveryIso(ymd), { ...o, timeZone: 'UTC' })

/**
 * انتخاب تاریخ تحویل با قوانین کسب‌وکار (همان تابع‌های lib/delivery.ts که سرور هم اجرا می‌کند):
 *  - leadTime=false (شیرینی، کاپ‌کیک، دسر، لوازم): تحویل همان روز تا پیش از مهلت پذیرش.
 *  - leadTime=true (هر کیک): امروز غیرفعال؛ زودترین تاریخ = نخستین روز کاریِ بعد.
 * مقدار `value` به‌صورت YYYY-MM-DD (تقویم تهران) است.
 */
export function DeliveryCalendar({ value, onChange, leadTime }: { value: string; onChange: (ymd: string) => void; leadTime: boolean }) {
  // «امروز» به ساعت واقعی بستگی دارد؛ فقط بعد از mount محاسبه می‌شود تا با HTML سرور ناسازگار نشود
  const mounted = useMounted()
  const days = useMemo(() => (mounted ? calendarDays({ leadTime }) : []), [mounted, leadTime])
  const earliest = mounted ? earliestDelivery(leadTime) : ''
  const sameDay = mounted && sameDayOpen()

  // اگر قانون عوض شد (مثلاً کیک به سبد اضافه شد) و تاریخ انتخاب‌شده دیگر مجاز نیست، انتخاب پاک می‌شود
  useEffect(() => {
    if (value && days.length > 0 && days.find((d) => d.ymd === value)?.disabled !== false) onChange('')
  }, [days, value, onChange])

  return (
    <fieldset>
      <legend className="text-sm font-bold">تاریخ تحویل (تقویم شمسی)</legend>
      <p className={cn('mt-2 flex items-start gap-2 rounded-2xl p-3 text-xs leading-6', leadTime ? 'bg-butter/60' : 'bg-mint/40')} role="status">
        <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {leadTime ? (
            <>سفارش شما <b>کیک</b> دارد؛ تحویل همان روز ممکن نیست و حداقل <b>یک روز کاری</b> زمان پخت لازم است.</>
          ) : sameDay ? (
            <>شیرینی، دسر و لوازم جشن تا ساعت {toFa(WORKSHOP.sameDayCutoffHour)} امروز برای <b>تحویل همان روز</b> پذیرفته می‌شود (ساعت کار {toFa(WORKSHOP.openHour)} تا {toFa(WORKSHOP.closeHour)}).</>
          ) : (
            <>مهلت تحویل همان‌روز امروز تمام شده است.</>
          )}{' '}
          {earliest && <>زودترین تحویل: <b>{fmt(earliest, { weekday: 'long', day: 'numeric', month: 'long' })}</b>. جمعه‌ها تعطیل است.</>}
        </span>
      </p>
      {!mounted && <div className="mt-3 h-40 animate-pulse rounded-2xl bg-muted sm:h-24" aria-hidden />}
      <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {days.map((d, i) => {
          const selected = value === d.ymd
          const why = d.reason ? DELIVERY_MESSAGES[d.reason] : ''
          return (
            <button
              key={d.ymd}
              type="button"
              disabled={d.disabled}
              onClick={() => onChange(d.ymd)}
              aria-pressed={selected}
              title={why || undefined}
              aria-label={`${fmt(d.ymd, { weekday: 'long', day: 'numeric', month: 'long' })}${d.reason === 'closed' ? ' — تعطیل' : why ? ` — ${why}` : ''}`}
              className={cn(
                'relative flex flex-col items-center rounded-2xl border-2 px-1 py-2 text-xs transition-all',
                selected ? 'border-cocoa bg-cocoa text-cream' : 'border-border bg-white hover:border-cocoa/40',
                d.isEarliest && !selected && 'border-caramel',
                d.disabled && 'cursor-not-allowed opacity-40',
                d.reason === 'closed' && 'line-through',
              )}
            >
              {i === 0 && <span className="text-[10px] font-bold">امروز</span>}
              <span>{fmt(d.ymd, { weekday: 'short' })}</span>
              <span className="font-display text-xl leading-tight">{fmt(d.ymd, { day: 'numeric' })}</span>
              <span className="text-[10px] opacity-80">{fmt(d.ymd, { month: 'short' })}</span>
              {d.reason === 'cake_lead_time' && <Lock className="absolute end-1 top-1 size-3" aria-hidden />}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
