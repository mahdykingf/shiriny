'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useStore } from '@/lib/store'
import { CakeLoader } from './cake-loader'

// سبد خرید + فرم پرداخت + تقویم تحویل: حدود ۱۳۲+۲۳۸+۵۵ خط کد که برای رندر اول صفحه لازم نیست.
// ssr:false ⇒ در HTML اولیه نیست و جاوااسکریپتش در بستهٔ اصلی صفحه قرار نمی‌گیرد.
const CartDrawer = dynamic(() => import('./cart-drawer').then((m) => m.CartDrawer), {
  ssr: false,
  // اگر کاربر قبل از رسیدن کد سبد آن را باز کند، کیک لودینگ نشان داده می‌شود (نه صفحهٔ خالی)
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-cocoa/30 backdrop-blur-sm">
      <div className="rounded-3xl bg-cream p-6 shadow-xl"><CakeLoader size="md" label="در حال باز کردن سبد…" /></div>
    </div>
  ),
})

/**
 * قطعهٔ سبد خرید در دو حالت بارگذاری می‌شود:
 *  1) اولین باری که کاربر سبد را باز کند (فوری)
 *  2) پس از پایان بارگذاری صفحه و زمان بیکاری مرورگر (تا اولین کلیک بدون تأخیر باشد)
 */
export function CartDrawerLazy() {
  const { cartOpen } = useStore()
  const [wanted, setWanted] = useState(false)

  useEffect(() => {
    if (wanted) return
    if (cartOpen) {
      setWanted(true)
      return
    }
    let cancelled = false
    let idleId: number | undefined
    let timerId: number | undefined
    const schedule = () => {
      if (cancelled) return
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(() => setWanted(true), { timeout: 6000 })
      else timerId = window.setTimeout(() => setWanted(true), 3000)
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    return () => {
      cancelled = true
      window.removeEventListener('load', schedule)
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId)
      if (timerId !== undefined) window.clearTimeout(timerId)
    }
  }, [cartOpen, wanted])

  return wanted ? <CartDrawer /> : null
}
