'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import { Toman } from '@/components/ui/toman'
import { useStore } from '@/lib/store'
import { toFa } from '@/lib/format'
import { productImages } from '@/lib/gallery'
import { cn } from '@/lib/utils'
import type { Product } from '@/lib/types'
import { ProductGallery } from './product-gallery'
import { ProductModal } from './product-modal'

function CakeCard({ product, index, onOpen }: { product: Product; index: number; onOpen: (p: Product, el: HTMLElement) => void }) {
  const hasDiscount = Boolean(product.oldPrice && product.oldPrice > product.price)
  const percent = hasDiscount ? Math.round((1 - product.price / product.oldPrice!) * 100) : 0
  const images = productImages(product)
  // در ردیف افقی، Swipe روی عکس باید ردیف را حرکت بدهد (نه گالری داخلی)؛ فقط کاور در کارت می‌آید و همهٔ نماها در مودال جزئیات هستند.
  const cover = images.slice(0, 1)
  const cellRef = useRef<HTMLLIElement>(null)
  const open = () => cellRef.current && onOpen(product, cellRef.current)

  return (
    <li
      ref={cellRef}
      data-cake-card
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
      className="cake-card-in group relative flex w-[240px] shrink-0 snap-start flex-col px-1.5 pt-3 pb-5 sm:w-[270px] sm:px-2 md:w-[290px]"
    >
      <div className="cake-card relative flex h-full flex-col rounded-[1.6rem] border border-white/70 bg-white/55 p-3 sm:rounded-[2rem] sm:p-4">
        <div className="relative w-full">
          {/* هالهٔ نور گرم پشت کیک */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-[4%] -top-2 bottom-2 rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_30%,rgba(255,214,140,.65),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-within:opacity-100"
          />
          <div className="cake-photo relative aspect-square w-full overflow-hidden rounded-[1.2rem] drop-shadow-[0_10px_8px_rgba(58,33,21,.22)]">
            <ProductGallery
              images={cover}
              alt={product.name}
              sizes="(max-width: 640px) 240px, (max-width: 768px) 270px, 290px"
              className="size-full"
              imgClassName="cake-img p-1 mix-blend-multiply"
              onOpen={open}
              openLabel={`مشاهدهٔ جزئیات ${product.name}`}
            >
              {(hasDiscount || product.badge) && (
                <span className="pointer-events-none absolute top-1 start-1 z-10 -rotate-6 rounded-full bg-cocoa px-2 py-0.5 text-[10px] font-bold text-cream sm:text-xs">
                  {hasDiscount ? `${toFa(percent)}٪ تخفیف` : product.badge}
                </span>
              )}
              {images.length > 1 && (
                <span aria-hidden className="pointer-events-none absolute bottom-2 end-1 z-10 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[10px] font-bold shadow-sm sm:text-xs">
                  <Images className="size-3.5" /> {toFa(images.length)}
                </span>
              )}
            </ProductGallery>
          </div>
          {/* پایهٔ کیک */}
          <span aria-hidden className="mx-auto -mt-1 block h-3 w-[82%] rounded-[50%] bg-gradient-to-b from-white to-[#e2c89d] shadow-[0_8px_10px_rgba(58,33,21,.3)]" />
        </div>

        {/* نام و قیمت */}
        <button
          type="button"
          onClick={open}
          aria-haspopup="dialog"
          className="mt-4 w-full rounded-xl bg-white/90 px-2 py-2 text-center shadow-sm outline-none transition-[background-color,box-shadow] duration-300 hover:bg-white hover:shadow-md focus-visible:ring-4 focus-visible:ring-caramel/60"
        >
          <span className="line-clamp-2 block min-h-[2.5em] text-balance text-xs font-bold leading-5 sm:text-sm">{product.name}</span>
          <span className="mt-0.5 block text-xs font-extrabold text-chocolate sm:text-sm">
            {hasDiscount && (
              <del className="me-2 text-[11px] font-normal text-muted-foreground">
                <span className="sr-only">قیمت اصلی: </span>
                <Toman value={product.oldPrice!} />
              </del>
            )}
            <Toman value={product.price} />
          </span>
        </button>
      </div>
    </li>
  )
}

/**
 * ویترین کیک‌های تولد: یک ردیف افقی قابل Swipe (لمس) و کشیدن با ماوس، با scroll-snap و دکمه‌های قبلی/بعدی (دسکتاپ).
 * فقط دستهٔ «کیک‌های تولد» نمایش داده می‌شود؛ نام و قیمت مستقیم از همان دادهٔ فروشگاه می‌آید.
 */
export function CakeVitrine() {
  const { products } = useStore()
  const [open, setOpen] = useState<Product | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const cakes = products.filter((p) => p.category === 'cakes')

  const close = useCallback(() => {
    setOpen(null)
    openerRef.current?.focus()
  }, [])

  const updateEdges = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    // در RTL مقدار scrollLeft منفی است؛ قدر مطلق آن فاصله از «شروع» است
    const pos = Math.abs(el.scrollLeft)
    const max = el.scrollWidth - el.clientWidth
    const next = { start: pos < 4, end: pos > max - 4 }
    setEdge((cur) => (cur.start === next.start && cur.end === next.end ? cur : next))
  }, [])

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    updateEdges()
    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        updateEdges()
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(updateEdges)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
    }
  }, [updateEdges, cakes.length])

  // کشیدن با ماوس (روی لمس، اسکرول بومی کار می‌کند)
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    let down = false
    let moved = false
    let startX = 0
    let startScroll = 0
    let pid = -1
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      down = true
      moved = false
      startX = e.clientX
      startScroll = el.scrollLeft
      pid = e.pointerId
    }
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== pid) return
      const dx = e.clientX - startX
      if (!moved && Math.abs(dx) > 5) {
        moved = true
        el.setPointerCapture(pid)
        el.dataset.dragging = 'true' // snap و smooth موقتاً خاموش تا کشیدن بی‌لرزش باشد
      }
      if (moved) el.scrollLeft = startScroll - dx
    }
    const end = (e: PointerEvent) => {
      if (!down || e.pointerId !== pid) return
      down = false
      if (moved) {
        if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid)
        delete el.dataset.dragging // با برگشتن snap، کارت نرم در جای خود می‌نشیند
      }
    }
    // بعد از کشیدن، کلیک ناخواسته روی کارت (باز شدن مودال) خنثی شود
    const onClickCapture = (e: MouseEvent) => {
      if (moved) {
        e.preventDefault()
        e.stopPropagation()
        moved = false
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    el.addEventListener('click', onClickCapture, true)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
      el.removeEventListener('click', onClickCapture, true)
    }
  }, [cakes.length])

  const scrollByCard = useCallback((dir: 1 | -1) => {
    const el = trackRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('[data-cake-card]')
    const step = (card?.getBoundingClientRect().width ?? el.clientWidth * 0.8) * (el.clientWidth > 900 ? 2 : 1)
    const rtl = getComputedStyle(el).direction === 'rtl'
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // dir=1 یعنی «بعدی» (در RTL به سمت چپ)
    el.scrollBy({ left: dir * step * (rtl ? -1 : 1), behavior: reduced ? 'auto' : 'smooth' })
  }, [])

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.target !== e.currentTarget) return
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    if (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) scrollByCard(1)
    else if (e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) scrollByCard(-1)
    else return
    e.preventDefault()
  }

  if (cakes.length === 0) return null

  const navBtn =
    'absolute top-1/2 z-20 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white text-cocoa shadow-[0_10px_24px_-6px_rgba(58,33,21,.45)] ring-1 ring-cocoa/10 transition-[transform,opacity,background-color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:scale-110 hover:bg-cream active:scale-95 focus-visible:ring-4 focus-visible:ring-caramel/60 disabled:pointer-events-none disabled:scale-90 disabled:opacity-0 md:flex'

  return (
    <section id="vitrine" aria-labelledby="vitrine-title" className="scroll-mt-24 bg-cream pt-6 pb-16 md:pb-24">
      <div className="mx-auto max-w-6xl px-3 sm:px-4">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full bg-candy/50 px-4 py-1 text-sm font-bold">کیک‌های تولد امروز</span>
          <h2 id="vitrine-title" className="text-3d mt-4 text-balance font-display text-4xl md:text-6xl">ویترین کیک‌های تولد</h2>
          <p className="mt-3 max-w-xl text-pretty leading-7 text-muted-foreground">
            ردیف را با دست بکشید یا با فلش‌ها حرکت دهید؛ روی هر کیک بزنید تا مشخصات و همهٔ عکس‌هایش باز شود.
          </p>
        </div>

        <div className="relative mt-10">
          <div className="rounded-[2.2rem] bg-gradient-to-b from-[#6a3f29] via-[#4a2a1b] to-[#3a2115] p-2.5 shadow-[0_30px_60px_rgba(58,33,21,.35)] sm:rounded-[3rem] sm:p-4">
            <div aria-hidden className="mx-auto mb-2 h-2.5 w-[92%] rounded-full bg-gradient-to-r from-butter via-white to-butter shadow-[0_8px_40px_10px_rgba(255,214,140,.6)]" />

            <div className="relative overflow-hidden rounded-[1.6rem] bg-[linear-gradient(180deg,#fff8ec_0%,#f6e6c8_55%,#efd9b3_100%)] shadow-[inset_0_10px_30px_rgba(58,33,21,.25),inset_0_-8px_20px_rgba(58,33,21,.15)] sm:rounded-[2.2rem]">
              <ul
                ref={trackRef}
                tabIndex={0}
                onKeyDown={onKeyDown}
                aria-label={`${toFa(cakes.length)} کیک تولد؛ برای حرکت بین کیک‌ها بکشید یا از کلیدهای جهت‌دار استفاده کنید`}
                className={cn(
                  'cake-track flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain px-3 pt-3 sm:px-4',
                  '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-caramel/60',
                )}
              >
                {cakes.map((p, i) => (
                  <CakeCard
                    key={p.id}
                    product={p}
                    index={i}
                    onOpen={(prod, el) => {
                      openerRef.current = el
                      setOpen(prod)
                    }}
                  />
                ))}
              </ul>
              {/* طبقهٔ شیشه‌ای */}
              <div aria-hidden className="h-3.5 bg-gradient-to-b from-white/95 via-[#f1dcb9] to-[#c9a778] shadow-[0_10px_16px_rgba(58,33,21,.3)]" />
              {/* محوشدگی لبه‌ها */}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 start-0 w-8 bg-gradient-to-r from-[#f6e6c8]/80 to-transparent rtl:bg-gradient-to-l sm:w-14" />
              <div aria-hidden className="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-[#f6e6c8]/80 to-transparent rtl:bg-gradient-to-r sm:w-14" />
              {/* بازتاب شیشه */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_26%,rgba(255,255,255,.22)_38%,transparent_50%,transparent_68%,rgba(255,255,255,.14)_76%,transparent_84%)]"
              />
            </div>

            <div aria-hidden className="mx-auto mt-2 h-4 w-[96%] rounded-b-2xl bg-gradient-to-b from-[#5a3422] to-[#2c180f]" />
          </div>

          {/* دکمه‌های ناوبری (دسکتاپ). در RTL «قبلی» سمت راست و «بعدی» سمت چپ است */}
          <button type="button" onClick={() => scrollByCard(-1)} disabled={edge.start} aria-label="کیک‌های قبلی" className={cn(navBtn, 'start-1 lg:-start-5')}>
            <ChevronRight className="size-6 ltr:rotate-180" aria-hidden />
          </button>
          <button type="button" onClick={() => scrollByCard(1)} disabled={edge.end} aria-label="کیک‌های بعدی" className={cn(navBtn, 'end-1 lg:-end-5')}>
            <ChevronLeft className="size-6 ltr:rotate-180" aria-hidden />
          </button>
        </div>
      </div>

      {open && <ProductModal product={cakes.find((p) => p.id === open.id) ?? open} onClose={close} />}
    </section>
  )
}
