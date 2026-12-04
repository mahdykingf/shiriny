'use client'

import { useEffect, type RefObject } from 'react'
import { track } from './analytics-client'

const seen = new Set<string>()

/** وقتی کارت محصول ≥۶۰٪ دیده شد، یک‌بار در هر بارگذاری صفحه product_view ثبت می‌شود. */
export function useTrackView(ref: RefObject<Element | null>, productId: string) {
  useEffect(() => {
    const el = ref.current
    if (!el || seen.has(productId) || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !seen.has(productId)) {
          seen.add(productId)
          track('product_view', { productId })
          io.disconnect()
        }
      },
      { threshold: 0.6 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, productId])
}
