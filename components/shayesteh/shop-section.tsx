'use client'

import { useRef, useState } from 'react'
import { Cake, Check, Cookie, IceCreamCone, PartyPopper, ShoppingBag, type LucideIcon } from 'lucide-react'
import { useStore } from '@/lib/store'
import { CATEGORIES } from '@/lib/seed'
import { toFa } from '@/lib/format'
import { unitPriceHint } from '@/lib/units'
import { cn } from '@/lib/utils'
import type { CategoryId, Product } from '@/lib/types'
import { Toman } from '@/components/ui/toman'
import { useTrackView } from '@/lib/use-track-view'
import { useTilt } from '@/lib/use-tilt'
import { productImages } from '@/lib/gallery'
import { ProductGallery } from './product-gallery'
import { ProductModal } from './product-modal'

/** آیکون خطی هر دسته (به‌جای عکس دسته؛ تا هیچ عکس واقعی‌ای پیش‌فرض دسته نباشد) */
const CATEGORY_ICON: Record<CategoryId, LucideIcon> = { cakes: Cake, pastries: Cookie, desserts: IceCreamCone, addons: PartyPopper }

function ProductCard({ product, onOpen }: { product: Product; onOpen: (p: Product) => void }) {
  const { addToCart, cart } = useStore()
  const [added, setAdded] = useState(false)
  const cardRef = useRef<HTMLElement>(null)
  useTrackView(cardRef, product.id)
  useTilt(cardRef, 6)
  const inCart = cart.find((l) => l.productId === product.id)?.qty ?? 0
  const soldOut = product.stock <= 0 || inCart >= product.stock
  const hasDiscount = Boolean(product.oldPrice && product.oldPrice > product.price)
  const percent = hasDiscount ? Math.round((1 - product.price / product.oldPrice!) * 100) : 0

  return (
    <article ref={cardRef} className="tilt-3d group relative flex min-w-0 flex-col rounded-[1.5rem] border border-border/70 bg-card p-2.5 soft-shadow hover:-translate-y-1.5 sm:rounded-[2rem] sm:p-4">
      <div className="tilt-pop relative aspect-square overflow-hidden">
        <ProductGallery
          images={productImages(product)}
          alt={product.name}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 25vw"
          className="size-full"
          imgClassName="p-2 mix-blend-multiply"
          onOpen={() => onOpen(product)}
          openLabel={`جزئیات ${product.name}`}
        >
          {(hasDiscount || product.badge) && (
            <span className="pointer-events-none absolute top-1 start-1 z-10 -rotate-6 rounded-full bg-cocoa px-2 py-0.5 text-[10px] font-bold text-cream sm:top-2 sm:start-2 sm:px-3 sm:py-1 sm:text-xs">
              {hasDiscount ? `${toFa(percent)}٪ تخفیف` : product.badge}
            </span>
          )}
        </ProductGallery>
      </div>
      <div className="mt-3 flex flex-1 flex-col gap-1 sm:mt-4">
        <h3 className="text-balance font-display text-base leading-snug sm:text-xl">
          <button type="button" onClick={() => onOpen(product)} aria-haspopup="dialog" className="text-start hover:underline focus-visible:underline">{product.name}</button>
        </h3>
        <p className="line-clamp-2 text-pretty text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">{product.description}</p>
        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-0.5">
            <div>
              {hasDiscount && (
                <p className="text-xs text-muted-foreground">
                  <span className="sr-only">قیمت اصلی: </span>
                  <del><Toman value={product.oldPrice!} /></del>
                </p>
              )}
              <p className="text-sm font-extrabold text-chocolate sm:text-lg">
                {hasDiscount && <span className="sr-only">قیمت با تخفیف: </span>}
                <Toman value={product.price} />
              </p>
              {unitPriceHint(product) && <p className="text-[11px] font-bold text-chocolate/70 sm:text-xs">{unitPriceHint(product)}</p>}
            </div>
            <p className="text-xs text-muted-foreground">{product.stock > 0 ? `موجودی: ${toFa(product.stock)}` : 'ناموجود'}</p>
          </div>
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              addToCart(product.id)
              setAdded(true)
              setTimeout(() => setAdded(false), 1200)
            }}
            className="btn-3d mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream hover:bg-chocolate disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:py-3 sm:text-base"
          >
            {added ? <Check className="size-5" aria-hidden /> : <ShoppingBag className="size-5" aria-hidden />}
            <span>{added ? 'اضافه شد' : soldOut ? (product.stock <= 0 ? 'ناموجود' : 'حداکثر موجودی در سبد') : 'افزودن به سبد'}</span>
            <span className="sr-only">{`«${product.name}»`}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

export function ShopSection() {
  const { products } = useStore()
  const [active, setActive] = useState<CategoryId | 'all'>('all')
  const [open, setOpen] = useState<Product | null>(null)
  const list = active === 'all' ? products : products.filter((p) => p.category === active)

  return (
    <section id="shop" className="scroll-mt-24 bg-cream py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full bg-mint px-4 py-1 text-sm font-bold">تازه از تنور امروز</span>
          <h2 className="text-3d mt-4 text-balance font-display text-4xl md:text-6xl">همهٔ محصولات شایسته</h2>
          <p className="mt-3 max-w-xl text-pretty leading-7 text-muted-foreground">
            هر سفارش پس از تایید مغازه، ظرف یک روز کاری در آشپزخانه ما با مواد اولیه تازه آماده می‌شود.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActive(active === c.id ? 'all' : c.id)}
              aria-pressed={active === c.id}
              className={cn(
                'flex items-center gap-3 rounded-3xl border-2 p-3 text-start transition-all hover:-translate-y-0.5',
                active === c.id ? 'border-cocoa bg-white soft-shadow' : 'border-transparent bg-white/60',
              )}
            >
              <span className={cn('relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-cocoa sm:size-14', c.color)}>
                {(() => {
                  const Icon = CATEGORY_ICON[c.id]
                  return <Icon className="size-6 sm:size-7" aria-hidden />
                })()}
              </span>
              <span className="text-sm font-bold leading-6">{c.name}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setActive('all')}
            className={cn('rounded-full px-5 py-2 text-sm font-bold transition-colors', active === 'all' ? 'bg-cocoa text-cream' : 'bg-white')}
          >
            نمایش همه محصولات
          </button>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} onOpen={setOpen} />
          ))}
          {list.length === 0 && <p className="col-span-full py-12 text-center text-muted-foreground">فعلاً محصولی در این دسته نیست.</p>}
        </div>
      </div>
      {open && <ProductModal product={products.find((p) => p.id === open.id) ?? open} onClose={() => setOpen(null)} />}
    </section>
  )
}
