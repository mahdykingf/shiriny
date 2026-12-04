'use client'

import { useRef } from 'react'
import { useTilt } from '@/lib/use-tilt'
import { cn } from '@/lib/utils'

/** پوشش سه‌بعدی برای کارت‌های بخش‌های سرور (درباره ما، مراحل سفارش، ...) */
export function Tilt({ children, className, max = 6 }: { children: React.ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useTilt(ref, max)
  return (
    <div ref={ref} className={cn('tilt-3d', className)}>
      {children}
    </div>
  )
}
