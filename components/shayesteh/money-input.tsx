'use client'

import { useLayoutEffect, useRef } from 'react'
import { formatAmount, normalizeDigits } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  value: number | undefined
  onChange: (n: number | undefined) => void
  label: string
  max?: number
  placeholder?: string
  className?: string
  /** مقدار خالی به‌جای 0 به صورت undefined گزارش شود (مثلاً قیمت قبل از تخفیف) */
  allowEmpty?: boolean
  disabled?: boolean
  id?: string
}

/** ورودی مبلغ: هنگام تایپ جداکنندهٔ سه‌رقمی می‌گذارد، ارقام فارسی را تبدیل می‌کند و واحد «تومان» را نشان می‌دهد. */
export function MoneyInput({ value, onChange, label, max = 1_000_000_000, placeholder, className, allowEmpty = false, disabled = false, id }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const digitsBeforeCaret = useRef<number | null>(null)
  const text = value === undefined || (allowEmpty && value === 0) ? '' : formatAmount(value)

  // بعد از قالب‌بندی دوباره، مکان‌نما را کنار همان رقمی نگه می‌دارد که کاربر ویرایش می‌کرد
  useLayoutEffect(() => {
    const el = ref.current
    const want = digitsBeforeCaret.current
    if (!el || want === null) return
    digitsBeforeCaret.current = null
    let seen = 0
    let pos = 0
    while (pos < el.value.length && seen < want) {
      if (/\d/.test(el.value[pos])) seen++
      pos++
    }
    el.setSelectionRange(pos, pos)
  }, [text])

  return (
    // wrapper هم LTR است تا «تومان» همیشه سمت راست (فیزیکی) بماند و روی عدد نیفتد (در صفحهٔ RTL، end = چپ بود و با عدد هم‌پوشانی داشت)
    <span dir="ltr" className="relative block">
      <input
        ref={ref}
        id={id}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder ?? '0'}
        value={text}
        onChange={(e) => {
          const raw = e.target.value
          const caret = e.target.selectionStart ?? raw.length
          digitsBeforeCaret.current = normalizeDigits(raw.slice(0, caret)).replace(/\D/g, '').length
          const digits = normalizeDigits(raw).replace(/\D/g, '').slice(0, 12)
          if (digits === '') return onChange(allowEmpty ? undefined : 0)
          onChange(Math.min(max, Number(digits)))
        }}
        dir="ltr"
        className={cn('money w-full rounded-xl border-2 border-border bg-white py-2 pl-3 pr-16 text-left text-sm outline-none focus:border-cocoa disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60', className)}
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">تومان</span>
    </span>
  )
}
