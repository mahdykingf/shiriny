'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { track } from '@/lib/analytics-client'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

/** ثبت بازدید صفحه (به‌جز پنل مدیریت) و شروع استودیوی کیک. */
export function PageViewTracker() {
  const pathname = usePathname()
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return
    track('page_view', { path: pathname })
    // وقتی استودیو «بزودی» است، بازدید صفحهٔ آن «شروع طراحی» حساب نمی‌شود (قیف تبدیل خراب نشود)
    if (pathname === '/studio' && CUSTOM_CAKE_ENABLED) track('studio_start', { path: pathname })
  }, [pathname])
  return null
}
