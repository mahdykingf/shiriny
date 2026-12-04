'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { NoImage } from '@/components/ui/no-image'
import { productImages } from '@/lib/gallery'
import { useStore } from '@/lib/store'
import { lockScroll } from '@/lib/scroll-lock'
import { MIN_ORDER } from '@/lib/seed'
import { toFa } from '@/lib/format'
import { unitText } from '@/lib/units'
import { cn } from '@/lib/utils'
import { CheckoutForm } from './checkout-form'
import { Toman } from '@/components/ui/toman'

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function CartDrawer() {
  const { cartOpen, setCartOpen, cart, products, setQty } = useStore()
  const [stage, setStage] = useState<'cart' | 'checkout'>('cart')
  const [visible, setVisible] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const titleId = useId()

  const close = useCallback(() => {
    setCartOpen(false)
    window.setTimeout(() => setStage('cart'), 300)
  }, [setCartOpen])

  // باز/بسته شدن: انیمیشن، قفل اسکرول، تله‌ی فوکوس (Tab / Shift+Tab)، Escape و بازگرداندن فوکوس به دکمهٔ سبد
  useEffect(() => {
    if (!cartOpen) {
      setVisible(false)
      return
    }
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const raf = requestAnimationFrame(() => {
      setVisible(true)
      panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0)
      if (nodes.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      const active = document.activeElement
      const outside = !panel.contains(active)
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
      unlock()
      returnFocusRef.current?.focus?.({ preventScroll: true })
    }
  }, [cartOpen, close])

  const lines = cart
    .map((l) => ({ ...l, product: products.find((p) => p.id === l.productId) }))
    .filter((l): l is typeof l & { product: NonNullable<typeof l.product> } => Boolean(l.product))
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.qty, 0)
  const belowMin = subtotal < MIN_ORDER
  const shortBy = Math.max(0, MIN_ORDER - subtotal)
  const progress = Math.min(100, Math.round((subtotal / MIN_ORDER) * 100))

  return (
    // inert (به‌جای aria-hidden): وقتی سبد بسته است هیچ عنصر فوکوس‌پذیری داخلش قابل دسترسی نیست
    // و خطای «aria-hidden elements contain focusable elements» از بین می‌رود.
    // overflow-hidden: کشوی بسته (با translate بیرون از صفحه) نباید عرض صفحه را در موبایل بزرگ کند (باگ سرخوردن صفحه و پیدا شدن ✕ کنار صفحه)
    // invisible با تأخیر ۳۰۰ms: بعد از پایان انیمیشن بسته‌شدن کاملاً از چیدمان/رندر خارج می‌شود.
    <div
      className={cn('fixed inset-0 z-50 overflow-hidden', cartOpen ? 'pointer-events-auto visible' : 'pointer-events-none invisible transition-[visibility] delay-300')}
      inert={!cartOpen}
    >
      <div aria-hidden="true" className={cn('absolute inset-0 bg-cocoa/40 transition-opacity', visible ? 'opacity-100' : 'opacity-0')} onClick={close} />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'absolute top-0 start-0 flex h-app w-full max-w-lg flex-col bg-cream shadow-2xl outline-none transition-transform duration-300',
          visible ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full',
        )}
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5">
          <div className="flex items-center gap-2">
            {stage === 'checkout' && (
              <button type="button" onClick={() => setStage('cart')} className="flex size-11 items-center justify-center rounded-full hover:bg-muted" aria-label="بازگشت به سبد">
                <ArrowRight className="size-5" aria-hidden />
              </button>
            )}
            <h2 id={titleId} className="font-display text-2xl">
              {stage === 'cart' ? 'سبد خرید' : 'تکمیل سفارش'}
            </h2>
          </div>
          <button type="button" data-autofocus onClick={close} className="flex size-11 items-center justify-center rounded-full hover:bg-muted" aria-label="بستن سبد خرید">
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {stage === 'checkout' ? (
            <CheckoutForm key={cartOpen ? 'open' : 'closed'} kind="standard" subtotal={subtotal} />
          ) : lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <ShoppingBag className="size-14" aria-hidden />
              <p>سبد شما هنوز خالی است.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {lines.map((l) => (
                <li key={l.productId} className="flex items-center gap-2 rounded-3xl bg-white p-2.5 sm:gap-3 sm:p-3">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-peach/40">
                    {productImages(l.product)[0] ? (
                      <SmartImage src={productImages(l.product)[0]} alt="" fill sizes="128px" quality={75} className="object-contain mix-blend-multiply" />
                    ) : (
                      <NoImage compact />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">
                      {l.product.name}
                      {unitText(l.product) && <span className="ms-1.5 rounded-full bg-butter/60 px-2 py-0.5 align-middle text-[10px] font-bold">{unitText(l.product)}</span>}
                    </p>
                    <p className="text-sm">
                      {l.product.oldPrice && l.product.oldPrice > l.product.price && (
                        <del className="me-2 text-xs text-muted-foreground" aria-label="قیمت اصلی">
                          <Toman value={l.product.oldPrice} />
                        </del>
                      )}
                      <span className="text-muted-foreground"><Toman value={l.product.price} /></span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full bg-muted p-1">
                    <button
                      type="button"
                      onClick={() => setQty(l.productId, l.qty + 1)}
                      disabled={l.qty >= l.product.stock}
                      className="flex size-9 items-center justify-center rounded-full bg-white disabled:opacity-40"
                      aria-label={`افزایش تعداد ${l.product.name}`}
                    >
                      <Plus className="size-4" aria-hidden />
                    </button>
                    <span className="w-6 text-center text-sm font-bold" aria-live="polite">
                      {toFa(l.qty)}
                    </span>
                    <button type="button" onClick={() => setQty(l.productId, l.qty - 1)} className="flex size-9 items-center justify-center rounded-full bg-white" aria-label={`کاهش تعداد ${l.product.name}`}>
                      <Minus className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {stage === 'cart' && lines.length > 0 && (
          <footer className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex justify-between font-bold">
              <span>جمع کل</span>
              <span><Toman value={subtotal} /></span>
            </div>
            {belowMin && (
              <div className="mb-3 rounded-2xl bg-butter/50 p-3 text-sm" role="alert">
                <p className="font-medium">
                  حداقل مبلغ خرید <Toman value={MIN_ORDER} /> است. <Toman value={shortBy} /> دیگر به سبد اضافه کنید.
                </p>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-white"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  aria-label="پیشرفت تا حداقل مبلغ خرید"
                >
                  <div className="h-full rounded-full bg-cocoa transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
            <button
              type="button"
              disabled={belowMin}
              onClick={() => setStage('checkout')}
              className="w-full rounded-full bg-cocoa py-4 font-bold text-cream disabled:cursor-not-allowed disabled:opacity-50"
            >
              {belowMin ? <>حداقل خرید <Toman value={MIN_ORDER} /></> : 'ادامه و انتخاب زمان تحویل'}
            </button>
            <Link href="/track" onClick={() => setCartOpen(false)} className="mt-2 block py-2 text-center text-sm font-bold text-muted-foreground underline underline-offset-4 hover:text-cocoa">
              قبلاً سفارش داده‌اید؟ پیگیری سفارش
            </Link>
          </footer>
        )}
      </aside>
    </div>
  )
}
