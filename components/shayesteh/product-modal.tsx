'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, ShoppingBag, Sparkles, X } from 'lucide-react'
import { Toman } from '@/components/ui/toman'
import { useStore } from '@/lib/store'
import { toFa } from '@/lib/format'
import { unitText } from '@/lib/units'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'
import { productImages } from '@/lib/gallery'
import { lockScroll } from '@/lib/scroll-lock'
import type { Product } from '@/lib/types'
import { GalleryThumbs, ProductGallery } from './product-gallery'
import { SoonBadge } from './studio-coming-soon'

/** مودال جزئیات محصول با گالری قابل ورق‌زدن (برای همهٔ محصولات: کیک، شیرینی، دسر، لوازم). */
export function ProductModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const { addToCart, cart } = useStore()
  const [added, setAdded] = useState(false)
  const [active, setActive] = useState(0)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const controlRef = useRef<((i: number) => void) | null>(null)

  const images = productImages(product)
  const inCart = cart.find((l) => l.productId === product.id)?.qty ?? 0
  const soldOut = product.stock <= 0 || inCart >= product.stock
  const hasDiscount = Boolean(product.oldPrice && product.oldPrice > product.price)
  const percent = hasDiscount ? Math.round((1 - product.price / product.oldPrice!) * 100) : 0

  useEffect(() => {
    const unlock = lockScroll()
    closeRef.current?.focus({ preventScroll: true })
    return unlock
  }, [])

  // همگام‌سازی بندانگشتی با گالری: با کلیک روی بندانگشتی، همان عکس را در گالری نشان بده
  const pick = (i: number) => controlRef.current?.(i)

  const onKeyDialog = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    const items = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]')
    if (!items || items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-cocoa/75 sm:items-center sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDialog}
        className="relative grid max-h-[100dvh] w-full max-w-5xl overflow-y-auto overscroll-contain sm:max-h-[calc(100dvh-3rem)] rounded-t-[2rem] bg-cream soft-shadow sm:rounded-[2.5rem] md:grid-cols-[1.15fr_1fr]"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="absolute top-3 end-3 z-20 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md active:scale-95"
        >
          <X className="size-5" aria-hidden />
        </button>

        <div className="flex flex-col bg-[radial-gradient(ellipse_at_50%_35%,#fff8ec_0%,#f1dcb9_70%,#e4c79b_100%)]">
          <div className="relative h-[min(50dvh,32rem)] min-h-[15rem] md:h-[28rem]">
            <ProductGallery
              images={images}
              alt={product.name}
              sizes="(max-width: 768px) 100vw, 560px"
              quality={85}
              priority
              arrows="always"
              thumbs
              className="size-full"
              imgClassName="p-4"
              controlRef={controlRef}
              onIndexChange={setActive}
            />
          </div>
          <GalleryThumbs images={images} active={active} onPick={pick} alt={product.name} />
        </div>

        <div className="flex flex-col gap-4 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-8">
          <div>
            {(hasDiscount || product.badge) && (
              <span className="mb-2 inline-block rounded-full bg-cocoa px-3 py-1 text-xs font-bold text-cream">{hasDiscount ? `${toFa(percent)}٪ تخفیف` : product.badge}</span>
            )}
            <h3 id={titleId} className="text-balance font-display text-3xl leading-tight md:text-4xl">{product.name}</h3>
            <p className="mt-2 text-pretty leading-8 text-muted-foreground">{product.description}</p>
          </div>

          <dl className="grid gap-2 text-sm">
            <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3">
              <dt className="text-muted-foreground">قیمت</dt>
              <dd className="text-end font-extrabold text-chocolate">
                {hasDiscount && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    <del><Toman value={product.oldPrice!} /></del>
                  </span>
                )}
                <Toman value={product.price} />
              </dd>
            </div>
            {unitText(product) && (
              <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3">
                <dt className="text-muted-foreground">{product.unit === 'kg' ? 'وزن' : 'تعداد در بسته'}</dt>
                <dd className="font-bold">{unitText(product)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3">
              <dt className="text-muted-foreground">موجودی</dt>
              <dd className="font-bold">{product.stock > 0 ? `${toFa(product.stock)} عدد` : 'ناموجود'}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              addToCart(product.id)
              setAdded(true)
              setTimeout(() => setAdded(false), 1200)
            }}
            className="btn-3d flex w-full items-center justify-center gap-2 rounded-full bg-cocoa py-3.5 font-bold text-cream hover:bg-chocolate disabled:cursor-not-allowed disabled:opacity-50"
          >
            {added ? <Check className="size-5" aria-hidden /> : <ShoppingBag className="size-5" aria-hidden />}
            <span>{added ? 'اضافه شد' : soldOut ? (product.stock <= 0 ? 'ناموجود' : 'حداکثر موجودی در سبد') : 'افزودن به سبد'}</span>
          </button>

          {product.category === 'cakes' &&
            (CUSTOM_CAKE_ENABLED ? (
              <Link href="/studio" onClick={onClose} className="flex items-center justify-center gap-2 rounded-full bg-butter/70 py-3 text-sm font-bold hover:bg-butter">
                <Sparkles className="size-4" aria-hidden /> کیک دلخواه خودت را در استودیو بساز
              </Link>
            ) : (
              <p className="flex items-center justify-center gap-2 rounded-full bg-butter/40 py-3 text-sm font-bold text-cocoa/80" data-testid="modal-studio-soon">
                <Sparkles className="size-4" aria-hidden /> ساخت کیک سفارشی <SoonBadge />
              </p>
            ))}
        </div>
      </div>
    </div>
  )
}
