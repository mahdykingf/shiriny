import { Fragment } from 'react'
import { TOMAN_TEXT_RE, moneyParts } from '@/lib/format'
import { cn } from '@/lib/utils'

type TomanProps = {
  value: number
  /** مقدار منفی را با علامت «−» نشان بده (تخفیف، پرداخت‌شده)؛ وگرنه منفی به ۰ می‌رسد */
  signed?: boolean
  /** پیشوند «+» برای مبلغ‌های افزایشی (مثلاً مابه‌التفاوت گزینه) */
  plus?: boolean
  className?: string
}

/**
 * نمایش استاندارد هر مبلغ در سایت: `1,560,000 تومان`
 * رقم‌ها با JetBrains Mono و tabular-nums؛ ایزولهٔ جهتی <bdi> ترتیب علامت/عدد/واحد را در متن RTL حفظ می‌کند.
 */
export function Toman({ value, signed = false, plus = false, className }: TomanProps) {
  const { negative, digits } = moneyParts(value, { signed })
  return (
    <span className={cn('whitespace-nowrap', className)}>
      <bdi dir="ltr" className="money">
        {negative ? '\u2212' : plus ? '+' : ''}
        {digits}
      </bdi>{' '}
      تومان
    </span>
  )
}

/** رشته‌ای که با toman() ساخته شده (مثلاً پیام خطای سرور) را رندر می‌کند و مبلغ‌های داخل آن را با <Toman /> نشان می‌دهد. */
export function MoneyText({ text }: { text: string }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(TOMAN_TEXT_RE)) {
    const at = m.index ?? 0
    if (at > last) parts.push(<Fragment key={`t${last}`}>{text.slice(last, at)}</Fragment>)
    const raw = m[1]
    const negative = raw.startsWith('\u2212')
    const n = Number(raw.replace(/[^\d]/g, ''))
    parts.push(<Toman key={`m${at}`} value={negative ? -n : n} signed={negative} />)
    last = at + m[0].length
  }
  if (last === 0) return <>{text}</>
  if (last < text.length) parts.push(<Fragment key="tail">{text.slice(last)}</Fragment>)
  return <>{parts}</>
}
