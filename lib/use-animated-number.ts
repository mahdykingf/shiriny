'use client'

import { useEffect, useRef, useState } from 'react'

/** عدد را نرم به مقدار جدید می‌رساند (برای قیمت زنده). با prefers-reduced-motion بدون انیمیشن است. */
export function useAnimatedNumber(target: number, ms = 450) {
  const [value, setValue] = useState(target)
  const from = useRef(target)

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || from.current === target) {
      from.current = target
      setValue(target)
      return
    }
    const a = from.current
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const v = Math.round(a + (target - a) * (1 - Math.pow(1 - t, 3)))
      from.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])

  return value
}
