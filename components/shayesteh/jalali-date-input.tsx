'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { JALALI_MONTHS, jalaliMonthLength, jalaliToYmd, jalaliWeekdayIndex, ymdToJalali } from '@/lib/jalali'
import { toFa } from '@/lib/format'
import { tehranToday } from '@/lib/promo'
import { cn } from '@/lib/utils'

const WEEK = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']

type Props = {
  /** تاریخ میلادی «YYYY-MM-DD» (همان چیزی که در دیتابیس ذخیره می‌شود) یا رشتهٔ خالی */
  value: string
  onChange: (ymd: string) => void
  /** کمترین تاریخ مجاز (میلادی) */
  min?: string
  placeholder?: string
  className?: string
  label?: string
}

/** انتخاب‌گر تاریخ شمسی (جلالی) با ذخیرهٔ میلادی؛ جایگزین <input type="date"> که تقویم میلادی نشان می‌داد. */
export function JalaliDateInput({ value, onChange, min, placeholder = 'انتخاب تاریخ', className, label = 'تاریخ' }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const dialogId = useId()
  const today = ymdToJalali(tehranToday())
  const sel = value ? ymdToJalali(value) : null
  const [view, setView] = useState<{ jy: number; jm: number }>(() => ({ jy: (sel ?? today).jy, jm: (sel ?? today).jm }))

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const move = (delta: number) =>
    setView((v) => {
      const idx = v.jy * 12 + (v.jm - 1) + delta
      return { jy: Math.floor(idx / 12), jm: (idx % 12) + 1 }
    })

  const len = jalaliMonthLength(view.jy, view.jm)
  const offset = jalaliWeekdayIndex(view.jy, view.jm, 1)
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)]

  const pick = (d: number) => {
    onChange(jalaliToYmd(view.jy, view.jm, d))
    setOpen(false)
  }

  const text = sel ? `${toFa(sel.jd)} ${JALALI_MONTHS[sel.jm - 1]} ${toFa(sel.jy)}` : ''

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        aria-label={label}
        onClick={() => {
          const s = value ? ymdToJalali(value) : today
          setView({ jy: s.jy, jm: s.jm })
          setOpen((o) => !o)
        }}
        className={cn('flex w-full items-center justify-between gap-2 rounded-xl border-2 border-border bg-white px-3 py-2 text-start text-sm outline-none focus-visible:border-cocoa', className)}
      >
        <span className={cn(!text && 'text-muted-foreground')}>{text || placeholder}</span>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      {open && (
        <div id={dialogId} role="dialog" aria-label="تقویم شمسی" className="absolute inset-x-0 z-30 mt-2 min-w-[min(17rem,calc(100vw-2rem))] rounded-2xl border-2 border-border bg-white p-3 shadow-xl sm:inset-x-auto sm:end-0">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="ماه قبل" onClick={() => move(-1)} className="flex size-10 items-center justify-center rounded-full hover:bg-muted"><ChevronRight className="size-5" aria-hidden /></button>
            <p className="text-sm font-bold">{JALALI_MONTHS[view.jm - 1]} {toFa(view.jy)}</p>
            <button type="button" aria-label="ماه بعد" onClick={() => move(1)} className="flex size-10 items-center justify-center rounded-full hover:bg-muted"><ChevronLeft className="size-5" aria-hidden /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
            {WEEK.map((w) => <span key={w} className="py-1 font-bold">{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-sm">
            {cells.map((d, i) => {
              if (d === null) return <span key={`e${i}`} />
              const ymd = jalaliToYmd(view.jy, view.jm, d)
              const disabled = Boolean(min && ymd < min)
              const isSel = value === ymd
              const isToday = ymd === tehranToday()
              return (
                <button
                  key={d}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(d)}
                  aria-label={`${toFa(d)} ${JALALI_MONTHS[view.jm - 1]} ${toFa(view.jy)}`}
                  aria-pressed={isSel}
                  className={cn(
                    'aspect-square rounded-lg font-medium transition-colors',
                    isSel ? 'bg-cocoa text-cream' : 'hover:bg-butter/60',
                    isToday && !isSel && 'ring-2 ring-cocoa/40',
                    (i + 1) % 7 === 0 && !isSel && !disabled && 'text-destructive',
                    disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent',
                  )}
                >
                  {toFa(d)}
                </button>
              )
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-xs font-bold">
            <button type="button" onClick={() => { onChange(''); setOpen(false) }} className="flex min-h-10 items-center gap-1 rounded-full px-3 py-1 text-destructive hover:bg-destructive/10"><X className="size-3" aria-hidden />پاک‌کردن</button>
            <button type="button" onClick={() => { const t = tehranToday(); if (!min || t >= min) { onChange(t); setOpen(false) } else setView({ jy: today.jy, jm: today.jm }) }} className="min-h-10 rounded-full px-3 py-1 text-cocoa hover:bg-butter/60">امروز</button>
          </div>
        </div>
      )}
    </div>
  )
}
