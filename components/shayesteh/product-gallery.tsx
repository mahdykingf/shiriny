'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { NoImage } from '@/components/ui/no-image'
import { toFa } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  /** فهرست عکس‌ها به ترتیب نمایش؛ اولی کاور است. فهرست خالی ⇒ طرح خنثی «بدون تصویر» */
  images: string[]
  alt: string
  sizes: string
  quality?: number
  /** عکس اول با اولویت بارگذاری شود (برای مودال) */
  priority?: boolean
  /** کلاس ظرف بیرونی (ابعاد/aspect را والد تعیین می‌کند) */
  className?: string
  /** کلاس هر عکس */
  imgClassName?: string
  /** نوار بندانگشتی زیر گالری (دسکتاپ) */
  thumbs?: boolean
  /** فلش‌ها همیشه دیده شوند، یا فقط با hover/focus (روی لمس همیشه پنهان‌اند و Swipe کافی است) */
  arrows?: 'always' | 'hover'
  /** کلیک/Enter روی عکس (مثلاً باز کردن مودال جزئیات) */
  onOpen?: () => void
  openLabel?: string
  /** لایهٔ روی عکس (نشان تخفیف و ...) */
  children?: React.ReactNode
  /** با هر تغییر عکس فعال صدا زده می‌شود (برای همگام‌سازی بندانگشتی) */
  onIndexChange?: (i: number) => void
  /** دستگیرهٔ بیرونی برای رفتن به یک عکس مشخص (کلیک بندانگشتی) */
  controlRef?: React.MutableRefObject<((i: number) => void) | null>
}

const EXTERNAL = /^(https?:)?\/\/|^data:/i

/**
 * گالری قابل ورق‌زدن: Swipe روان با scroll-snap بومی مرورگر (موبایل)، دکمه‌های قبلی/بعدی، کلیدهای جهت‌دار،
 * نشانگر نقطه‌ای و بندانگشتی. جهت RTL/LTR را خودش تشخیص می‌دهد. با یک عکس فقط همان عکس نمایش داده می‌شود (بدون کنترل).
 * محصول بدون عکس: هیچ تصویر پیش‌فرضی نشان داده نمی‌شود، فقط طرح خنثی «بدون تصویر».
 */
export function ProductGallery(props: Props) {
  if (props.images.length === 0) {
    return (
      <div className={cn('relative', props.className)}>
        <NoImage />
        {props.children}
      </div>
    )
  }
  return <GalleryCarousel {...props} />
}

function GalleryCarousel({ images, alt, sizes, quality = 75, priority, className, imgClassName, thumbs = false, arrows = 'hover', onOpen, openLabel, children, onIndexChange, controlRef }: Props) {
  const list = images
  const n = list.length
  const key = list.join('|')
  const trackRef = useRef<HTMLDivElement>(null)
  const raf = useRef(0)
  const idBase = useId()
  const [index, setIndex] = useState(0)
  const [errors, setErrors] = useState<Record<number, number>>({})

  const isRtl = () => (trackRef.current ? getComputedStyle(trackRef.current).direction === 'rtl' : true)
  const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const goTo = useCallback(
    (i: number) => {
      const el = trackRef.current
      if (!el) return
      const target = Math.max(0, Math.min(n - 1, i))
      el.scrollTo({ left: (getComputedStyle(el).direction === 'rtl' ? -1 : 1) * target * el.clientWidth, behavior: reduced() ? 'auto' : 'smooth' })
      setIndex(target)
    },
    [n],
  )

  useEffect(() => {
    if (controlRef) controlRef.current = goTo
    return () => {
      if (controlRef) controlRef.current = null
    }
  }, [controlRef, goTo])
  useEffect(() => {
    onIndexChange?.(index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  // وقتی فهرست عکس‌ها عوض شد (محصول دیگر / ویرایش مدیر)، به اولین عکس برگرد
  useEffect(() => {
    setIndex(0)
    setErrors({})
    trackRef.current?.scrollTo({ left: 0 })
  }, [key])

  const onScroll = () => {
    if (raf.current) return
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      const el = trackRef.current
      if (!el || el.clientWidth === 0) return
      const i = Math.max(0, Math.min(n - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)))
      setIndex((cur) => (cur === i ? cur : i))
    })
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = isRtl() ? 'ArrowLeft' : 'ArrowRight'
    const prev = isRtl() ? 'ArrowRight' : 'ArrowLeft'
    if (e.key === next) goTo(index + 1)
    else if (e.key === prev) goTo(index - 1)
    else if (e.key === 'Home') goTo(0)
    else if (e.key === 'End') goTo(n - 1)
    else if ((e.key === 'Enter' || e.key === ' ') && onOpen && e.target === e.currentTarget) onOpen()
    else return
    e.preventDefault()
  }

  // خطای لود: بار اول بهینه‌ساز Next (SmartImage خودش بدون بهینه‌ساز دوباره تلاش می‌کند)؛ بار دوم (یا لینک بیرونی در بار اول) ⇒ طرح خنثی «بدون تصویر» (نه عکس شکسته و نه عکس دیگر)
  const onImgError = (i: number) =>
    setErrors((cur) => ({ ...cur, [i]: (cur[i] ?? 0) + 1 }))
  const failed = (i: number) => (errors[i] ?? 0) >= (EXTERNAL.test(list[i]) ? 1 : 2)

  const btn =
    'absolute top-1/2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-cocoa shadow-md transition-opacity hover:bg-white focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-0 active:scale-95'
  const arrowVis = arrows === 'always' ? 'opacity-100' : 'opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/gallery:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/gallery:opacity-100'

  return (
    <div className={cn('group/gallery relative', className)}>
      <div
        ref={trackRef}
        onScroll={n > 1 ? onScroll : undefined}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="group"
        aria-roledescription="گالری عکس"
        aria-label={n > 1 ? `${alt}؛ ${toFa(n)} عکس. با کشیدن یا کلیدهای جهت‌دار ورق بزنید` : alt}
        className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-caramel/60 [&::-webkit-scrollbar]:hidden"
      >
        {list.map((_, i) => (
          <div
            key={`${idBase}-${i}`}
            role="group"
            aria-roledescription="اسلاید"
            aria-label={`${toFa(i + 1)} از ${toFa(n)}`}
            aria-hidden={i === index ? undefined : true}
            onClick={onOpen}
            className={cn('relative size-full shrink-0 basis-full snap-center snap-always', onOpen && 'cursor-pointer')}
          >
            {failed(i) ? (
              <NoImage />
            ) : (
              <SmartImage
                src={list[i]}
                alt={i === 0 ? alt : `${alt} — عکس ${toFa(i + 1)}`}
                fill
                quality={quality}
                sizes={sizes}
                priority={priority && i === 0}
                loading={priority && i === 0 ? undefined : i < 2 && priority ? 'eager' : 'lazy'}
                draggable={false}
                onError={() => onImgError(i)}
                className={cn('select-none object-contain', imgClassName)}
              />
            )}
          </div>
        ))}
      </div>

      {children}

      {n > 1 && (
        <>
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="عکس قبلی" className={cn(btn, 'start-2', arrowVis)}>
            <ChevronRight className="size-5 ltr:rotate-180" aria-hidden />
          </button>
          <button type="button" onClick={() => goTo(index + 1)} disabled={index === n - 1} aria-label="عکس بعدی" className={cn(btn, 'end-2', arrowVis)}>
            <ChevronLeft className="size-5 ltr:rotate-180" aria-hidden />
          </button>

          <div className={cn('pointer-events-none absolute inset-x-0 bottom-1 z-10 flex justify-center', thumbs && 'md:hidden')}>
            <div className="pointer-events-auto flex items-center rounded-full bg-white/70 px-1 backdrop-blur-sm" role="tablist" aria-label="انتخاب عکس">
              {list.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`نمایش عکس ${toFa(i + 1)} از ${toFa(n)}`}
                  onClick={() => goTo(i)}
                  className="flex size-5 items-center justify-center"
                >
                  <span className={cn('block h-1.5 rounded-full transition-all', i === index ? 'w-4 bg-cocoa' : 'w-1.5 bg-cocoa/35')} />
                </button>
              ))}
            </div>
          </div>

          <p className="pointer-events-none absolute end-2 top-2 z-10 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-cocoa shadow-sm" aria-live="polite">
            {toFa(index + 1)} / {toFa(n)}
          </p>
        </>
      )}

      {onOpen && openLabel && <span className="sr-only">{openLabel}</span>}
    </div>
  )
}

/** نوار بندانگشتی زیر گالری (دسکتاپ)؛ با کلیک، گالری به همان عکس می‌رود. */
export function GalleryThumbs({ images, active, onPick, alt }: { images: string[]; active: number; onPick: (i: number) => void; alt: string }) {
  if (images.length < 2) return null
  return (
    <div className="hidden gap-2 overflow-x-auto p-1 md:flex" role="tablist" aria-label="بندانگشتی عکس‌ها">
      {images.map((s, i) => (
        <button
          key={`${s}-${i}`}
          type="button"
          role="tab"
          aria-selected={i === active}
          aria-label={`نمایش عکس ${toFa(i + 1)}`}
          onClick={() => onPick(i)}
          className={cn('relative size-14 shrink-0 overflow-hidden rounded-xl bg-white ring-2 transition-all', i === active ? 'ring-cocoa' : 'ring-transparent opacity-70 hover:opacity-100')}
        >
          <SmartImage src={s} alt={`${alt} — بندانگشتی ${toFa(i + 1)}`} fill quality={60} sizes="64px" className="object-cover" />
        </button>
      ))}
    </div>
  )
}
