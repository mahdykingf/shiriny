'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SmartImage } from '@/components/ui/smart-image'
import { CakeLoader } from './cake-loader'
import { cn } from '@/lib/utils'
import { detectGpuTier, type GpuTier } from '@/lib/webgl'

// فقط بعد از load + بیکاری مرورگر بارگذاری می‌شود (نگاه کنید به useEffect پایین)
const HeroScene = dynamic(() => import('./hero-scene'), { ssr: false })

/**
 * صحنهٔ هیرو: تیتر (children) در لایهٔ پشت، کیک سه‌بعدی تمام‌عرض در لایهٔ میانی، بج‌ها و دکمه‌ها (overlay) در لایهٔ جلو.
 * هیچ عکس موقتی نمایش داده نمی‌شود: تا آماده شدن کیک فقط یک درخشش نرم هست و کیک با محو شدن وارد می‌شود.
 * عکس ثابت فقط اگر WebGL پشتیبانی نشود (failed) جایگزین می‌شود.
 */
export function HeroStage({ children, overlay }: { children: React.ReactNode; overlay?: React.ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reduced, setReduced] = useState(false)
  // null = هنوز تشخیص داده نشده؛ تا آن موقع three.js بارگذاری نمی‌شود (دستگاه ضعیف اصلاً دانلودش نمی‌کند)
  const [tier, setTier] = useState<GpuTier | null>(null)

  const onReady = useCallback(() => setReady(true), [])
  const onFail = useCallback(() => setFailed(true), [])

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    const t = detectGpuTier()
    if (t === 'skip') {
      setFailed(true)
      return
    }
    // three.js (چند صد کیلوبایت + ساخت هندسه) نباید با رندر اول و دانلود فونت/تصاویر رقابت کند:
    // بعد از رویداد load و زمان بیکاری مرورگر شروع می‌شود (متن و دکمه‌ها فوراً دیده می‌شوند)
    let cancelled = false
    let idleId: number | undefined
    let timerId: number | undefined
    const start = () => {
      if (!cancelled) setTier(t)
    }
    const schedule = () => {
      if (cancelled) return
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(start, { timeout: 2000 })
      else timerId = window.setTimeout(start, 800)
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    return () => {
      cancelled = true
      window.removeEventListener('load', schedule)
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId)
      if (timerId !== undefined) window.clearTimeout(timerId)
    }
  }, [])

  // پارالاکس تیتر با حرکت موس (فقط دستگاه‌های دارای موس و بدون reduced-motion)
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const onMove = (e: PointerEvent) => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const r = el.getBoundingClientRect()
        const px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2))
        const py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2))
        el.style.setProperty('--px', px.toFixed(3))
        el.style.setProperty('--py', py.toFixed(3))
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div ref={stageRef} className="relative mt-6 h-[500px] sm:h-[560px] md:h-[640px]" style={{ perspective: '1400px' }}>
      {/* پرتوهای شیرینی‌فروشی پشت کیک */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden">
        <div className="hero-sunburst aspect-square w-[min(120vw,980px)] rounded-full" />
      </div>

      <div className="hero-title absolute inset-x-0 top-0 z-[1]">{children}</div>

      {/* درخشش نرم تا آماده شدن کیک (به‌جای عکس موقت) */}
      {!failed && (
        <div
          className={cn(
            'pointer-events-none absolute start-1/2 top-[56%] z-[2] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-500 rtl:translate-x-1/2',
            ready && 'opacity-0',
          )}
          aria-hidden={ready}
        >
          <div aria-hidden className="absolute left-1/2 top-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45 blur-3xl" />
          <CakeLoader size="lg" label="کیک در حال پخت…" className="relative" />
        </div>
      )}

      {/* بوم تمام‌عرض (به اندازهٔ کل پنجره) و کمی بلندتر از قاب تا شکرپاش و سایه هرگز بریده نشوند */}
      {!failed && (
        <div
          aria-hidden
          className={cn('absolute -bottom-12 -top-8 left-1/2 z-10 w-screen -translate-x-1/2 transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')}
        >
          {tier && <HeroScene tier={tier} onReady={onReady} onFail={onFail} reducedMotion={reduced} />}
        </div>
      )}

      {/* فقط اگر WebGL پشتیبانی نشود */}
      {failed && (
        <div className="pointer-events-none absolute inset-x-0 top-10 z-[5] mx-auto h-[420px] w-full max-w-xl overflow-hidden rounded-[2rem] md:top-4 md:h-[600px]">
          <SmartImage src="/images/hero-cake.webp" alt="" fill priority quality={85} sizes="(max-width: 768px) 100vw, 576px" className="object-cover" />
        </div>
      )}

      {overlay}
    </div>
  )
}
