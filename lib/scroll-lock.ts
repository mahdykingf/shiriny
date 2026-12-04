import { useEffect } from 'react'

/**
 * قفل اسکرول بدنهٔ صفحه با شمارنده.
 * مشکل قبلی: هر مودال/کشو مقدار قبلی body.style.overflow را ذخیره و در پایان برمی‌گرداند؛
 * با دو مودال هم‌زمان (یا اجرای دوبارهٔ effect) مقدار «hidden» به‌عنوان مقدار قبلی ذخیره می‌شد
 * و بعد از بسته‌شدن، اسکرول صفحه برای همیشه قفل می‌ماند (به‌ویژه روی موبایل).
 * اینجا فقط اولین قفل مقدار اصلی را ذخیره می‌کند و آخرین آزادسازی آن را برمی‌گرداند.
 */
let locks = 0
let saved: { overflow: string; overscroll: string } | null = null

export function lockScroll(): () => void {
  if (typeof document === 'undefined') return () => undefined
  const body = document.body
  if (locks === 0) {
    saved = { overflow: body.style.overflow, overscroll: body.style.overscrollBehavior }
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
  }
  locks += 1
  let released = false
  return () => {
    if (released) return
    released = true
    locks = Math.max(0, locks - 1)
    if (locks === 0 && saved) {
      body.style.overflow = saved.overflow
      body.style.overscrollBehavior = saved.overscroll
      saved = null
    }
  }
}

/** هوک: تا وقتی active درست است اسکرول صفحه قفل است. */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return
    return lockScroll()
  }, [active])
}
