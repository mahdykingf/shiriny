'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { detectGpuTier, type GpuTier } from '@/lib/webgl'
import { CakePreview, type PreviewDesign } from './cake-preview'
import { CakeLoader } from './cake-loader'

// three.js فقط در صفحهٔ استودیو لود می‌شود
const CakeStageScene = dynamic(() => import('./cake-stage-scene'), { ssr: false })

/**
 * محیط شیرینی‌پزی: دیوار گرم با نور پنجره و بوکه، میز چوبی، و کیک سه‌بعدی روی بشقاب چینی.
 * تا آماده‌شدن کیک هیچ عکس موقتی نمایش داده نمی‌شود (فقط درخشش نرم)؛ SVG قدیمی فقط اگر WebGL نبود.
 */
export function CakeStage({ design, pulse }: { design: PreviewDesign; pulse: number }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [tier, setTier] = useState<GpuTier | null>(null)
  const onReady = useCallback(() => setReady(true), [])
  const onFail = useCallback(() => setFailed(true), [])

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    setTier(detectGpuTier(true))
  }, [])

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* دیوار + نور پنجره */}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,#f6e7cf_0%,#efd9b6_58%,#e4c496_100%)]" />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_18%_0%,rgba(255,248,226,0.95),transparent_70%)]" />
      {/* بوکهٔ نورهای پس‌زمینه */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute start-[8%] top-[14%] size-14 rounded-full bg-[#fff3c4]/70 blur-md" />
        <span className="absolute start-[30%] top-[6%] size-9 rounded-full bg-[#ffe6a8]/70 blur-md" />
        <span className="absolute end-[12%] top-[16%] size-16 rounded-full bg-[#ffdca0]/60 blur-lg" />
        <span className="absolute end-[34%] top-[8%] size-8 rounded-full bg-white/60 blur-md" />
        <span className="absolute end-[4%] top-[40%] size-10 rounded-full bg-[#ffe2b0]/50 blur-md" />
      </div>
      {/* میز چوبی */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-[34%] bg-[linear-gradient(180deg,#d1a56d_0%,#b88650_45%,#9a6a3a_100%)] shadow-[inset_0_3px_0_rgba(255,255,255,0.35),inset_0_14px_18px_-10px_rgba(58,33,21,0.35)]"
      >
        <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(58,33,21,0.07)_0_2px,transparent_2px_84px)]" />
      </div>

      {/* درخشش نرم تا آماده شدن کیک */}
      {!failed && (
        <div className={cn('pointer-events-none absolute start-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-500 rtl:translate-x-1/2', ready && 'opacity-0')} aria-hidden={ready}>
          <CakeLoader size="md" label="در حال ساخت کیک…" />
        </div>
      )}

      {!failed && (
        <div aria-hidden className={cn('absolute inset-0 transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')}>
          {tier && <CakeStageScene tier={tier} design={design} pulse={pulse} onReady={onReady} onFail={onFail} reducedMotion={reduced} />}
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-3">
          <div className="max-h-full w-full max-w-[22rem]">
            <CakePreview design={design} />
            <p className="mt-2 rounded-xl bg-white/80 px-3 py-1.5 text-center text-[11px] font-bold text-[#3a2115]/80">
              نمایش سه‌بعدی روی این مرورگر فعال نشد. در تنظیمات Chrome گزینهٔ «Use graphics acceleration when available» را روشن کنید و صفحه را تازه کنید.
            </p>
          </div>
        </div>
      )}

      {/* وینیت سینمایی */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(58,33,21,0.22)_100%)]" />
    </div>
  )
}
