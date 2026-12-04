import { useEffect, useState } from 'react'

/**
 * ارتفاع کیبورد مجازی (px) و ارتفاع ناحیهٔ دیدنی را با visualViewport می‌دهد.
 * عناصر position:fixed که به پایین صفحه چسبیده‌اند (مثل چت پشتیبانی) روی iOS و بعضی اندروید‌ها
 * زیر کیبورد می‌رفتند چون dvh با کیبورد کوچک نمی‌شود.
 */
export function useKeyboardInset(): { inset: number; height: number | null } {
  const [state, setState] = useState<{ inset: number; height: number | null }>({ inset: 0, height: null })

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let raf = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
        // زیر ۸۰px یعنی نوار آدرس/ابزار مرورگر است، نه کیبورد
        setState((cur) => {
          const next = inset > 80 ? { inset, height: Math.round(vv.height) } : { inset: 0, height: null }
          return cur.inset === next.inset && cur.height === next.height ? cur : next
        })
      })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  return state
}
