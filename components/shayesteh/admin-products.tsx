'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Images, Plus, Search, Trash2 } from 'lucide-react'
import { CATEGORIES } from '@/lib/seed'
import { toFa, uid } from '@/lib/format'
import { UNIT_OPTIONS, cleanUnit } from '@/lib/units'
import { productImages } from '@/lib/gallery'
import { cn } from '@/lib/utils'
import type { CategoryId, Product, ProductUnit } from '@/lib/types'
import { Toman } from '@/components/ui/toman'
import { NoImage } from '@/components/ui/no-image'
import { MoneyInput } from './money-input'
import { GalleryManager } from './admin-gallery'

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const faDigits = (v: string) => v.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace('٫', '.').replace(/[^\d.]/g, '')

/**
 * ویرایش نام محصول: متن موقتی محلی است و فقط نام «غیرخالی» ذخیره می‌شود
 * (سرور نام خالی را رد می‌کند؛ پس پاک‌کردن موقت هنگام تایپ نباید خطا بدهد). با خروج از فیلد، نام خالی به نام قبلی برمی‌گردد.
 */
function ProductNameInput({ name, onCommit }: { name: string; onCommit: (name: string) => void }) {
  const [text, setText] = useState(name)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(name)
  }, [name, focused])
  return (
    <input
      className={cn(inputCls, 'font-bold')}
      aria-label={`نام محصول ${name}`}
      value={text}
      maxLength={120}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        setText(e.target.value)
        const v = e.target.value.trim()
        if (v && v !== name) onCommit(v)
      }}
      onBlur={() => {
        setFocused(false)
        if (!text.trim()) setText(name)
      }}
    />
  )
}

function UnitEditor({ product, onChange }: { product: Product; onChange: (u: { unit?: ProductUnit; unitValue?: number }) => void }) {
  const unit = product.unit ?? 'none'
  const [text, setText] = useState(product.unitValue ? String(product.unitValue) : '')
  return (
    <div className="flex gap-1.5">
      <select
        className={inputCls}
        aria-label={`واحد ${product.name}`}
        value={unit}
        onChange={(e) => {
          const next = e.target.value as ProductUnit
          if (next === 'none') {
            setText('')
            onChange({ unit: 'none' })
          } else onChange({ unit: next, unitValue: product.unitValue ?? (next === 'kg' ? 1 : undefined) })
          if (next !== 'none' && !product.unitValue && next === 'kg') setText('1')
        }}
      >
        {UNIT_OPTIONS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
      </select>
      {unit !== 'none' && (
        <input
          className={inputCls}
          aria-label={`مقدار ${product.name}`}
          inputMode="decimal"
          dir="ltr"
          placeholder={unit === 'kg' ? '۱' : '۸'}
          value={text}
          onChange={(e) => setText(faDigits(e.target.value))}
          onBlur={() => onChange({ unit, ...cleanUnit(unit, text) })}
        />
      )}
    </div>
  )
}

function ProductCard({ product: p, open, onToggle, upsertProduct, deleteProduct }: { product: Product; open: boolean; onToggle: () => void; upsertProduct: (p: Product, immediate?: boolean) => void; deleteProduct: (id: string) => void }) {
  const cat = CATEGORIES.find((c) => c.id === p.category)
  const images = productImages(p)
  const [confirmDel, setConfirmDel] = useState(false)
  const panelId = `product-panel-${p.id}`
  return (
    <article className={cn('rounded-3xl bg-white soft-shadow ring-1 transition-shadow', open ? 'ring-caramel/50' : 'ring-transparent')}>
      <div className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-muted">
          {images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={images[0]} alt={`کاور ${p.name}`} loading="lazy" className="size-full object-contain" />
          ) : (
            <NoImage compact />
          )}
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <ProductNameInput name={p.name} onCommit={(name) => upsertProduct({ ...p, name })} />
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="rounded-full bg-butter/60 px-2 py-0.5 font-bold text-cocoa">{cat?.short}</span>
            <span><Toman value={p.price} /></span>
            <span className={p.stock > 0 ? '' : 'font-bold text-destructive'}>{p.stock > 0 ? `موجودی ${toFa(p.stock)}` : 'ناموجود'}</span>
            <span className="inline-flex items-center gap-1"><Images className="size-3.5" aria-hidden /> {toFa(images.length)} عکس</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={panelId}
            className={cn('flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold', open ? 'bg-cocoa text-cream' : 'bg-butter/70')}
          >
            ویرایش و گالری <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
          {confirmDel ? (
            <span className="flex items-center gap-1 rounded-full bg-destructive/10 p-1 text-xs font-bold">
              <button type="button" onClick={() => deleteProduct(p.id)} className="rounded-full bg-destructive px-3 py-1.5 text-white">حذف قطعی</button>
              <button type="button" onClick={() => setConfirmDel(false)} className="rounded-full bg-white px-3 py-1.5">انصراف</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDel(true)} className="rounded-full p-2 text-destructive hover:bg-destructive/10" aria-label={`حذف ${p.name}`}>
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {open && (
        <div id={panelId} className="grid gap-5 border-t border-border p-3 sm:p-5 lg:grid-cols-[minmax(0,20rem)_1fr]">
          <div className="grid content-start gap-3">
            <label className="flex flex-col gap-1 text-xs font-bold">
              قیمت فروش
              <MoneyInput label={`قیمت ${p.name}`} value={p.price} onChange={(n) => upsertProduct({ ...p, price: n ?? 0 })} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold">
              قیمت قبل از تخفیف
              <MoneyInput allowEmpty label={`قیمت قبل از تخفیف ${p.name}`} placeholder="—" value={p.oldPrice} onChange={(n) => upsertProduct({ ...p, oldPrice: n })} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold">
              موجودی انبار
              <input className={inputCls} aria-label={`موجودی ${p.name}`} type="number" min={0} dir="ltr" value={p.stock} onChange={(e) => upsertProduct({ ...p, stock: Math.max(0, Math.floor(Number(e.target.value))) })} />
            </label>
            <div className="flex flex-col gap-1 text-xs font-bold">
              واحد / مقدار
              <UnitEditor product={p} onChange={(u) => upsertProduct({ ...p, unit: u.unit, unitValue: u.unitValue })} />
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-bold">گالری عکس‌های ویترین</h4>
            <GalleryManager product={p} onChange={(next) => upsertProduct(next, true)} />
          </div>
        </div>
      )}
    </article>
  )
}

export function ProductsTab({ products, upsertProduct, deleteProduct }: { products: Product[]; upsertProduct: (p: Product, immediate?: boolean) => void; deleteProduct: (id: string) => void }) {
  const [draft, setDraft] = useState({ name: '', category: 'cakes' as CategoryId, price: 0, oldPrice: undefined as number | undefined, stock: '', unit: 'none' as ProductUnit, unitValue: '' })
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<CategoryId | 'all'>('all')

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return products.filter((p) => (cat === 'all' || p.category === cat) && (needle === '' || p.name.toLowerCase().includes(needle)))
  }, [products, q, cat])

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-white soft-shadow">
        <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className="flex w-full items-center justify-between gap-2 p-4 text-start font-bold">
          <span className="flex items-center gap-2"><Plus className="size-5" aria-hidden /> افزودن محصول جدید</span>
          <ChevronDown className={cn('size-5 transition-transform', adding && 'rotate-180')} aria-hidden />
        </button>
        {adding && (
          <form
            className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault()
              const price = draft.price
              const stock = Number(draft.stock)
              const oldPrice = draft.oldPrice
              if (!draft.name.trim() || !(price > 0) || !(stock >= 0)) return
              const id = uid('p_')
              upsertProduct(
                {
                  id,
                  name: draft.name.trim(),
                  category: draft.category,
                  price,
                  oldPrice: oldPrice && oldPrice > price ? oldPrice : undefined,
                  stock,
                  image: '', // محصول جدید بدون عکس شروع می‌شود؛ فقط عکسی که خود مدیر آپلود کند ثبت می‌شود
                  description: '',
                  ...cleanUnit(draft.unit, draft.unitValue),
                },
                true,
              )
              setDraft({ name: '', category: draft.category, price: 0, oldPrice: undefined, stock: '', unit: 'none', unitValue: '' })
              setAdding(false)
              setCat('all')
              setQ('')
              setOpenId(id) // بلافاصله باز می‌شود تا عکس‌های محصول را اضافه کنید
            }}
          >
            <input className={cn(inputCls, 'lg:col-span-2')} placeholder="نام محصول" aria-label="نام محصول" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <select className={inputCls} aria-label="دسته" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as CategoryId })}>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.short}</option>)}
            </select>
            <MoneyInput label="قیمت فروش" placeholder="قیمت فروش" value={draft.price} onChange={(n) => setDraft({ ...draft, price: n ?? 0 })} />
            <MoneyInput allowEmpty label="قیمت قبل از تخفیف" placeholder="قبل از تخفیف" value={draft.oldPrice} onChange={(n) => setDraft({ ...draft, oldPrice: n })} />
            <input className={inputCls} placeholder="موجودی" aria-label="موجودی" inputMode="numeric" dir="ltr" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} />
            <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
              <select className={inputCls} aria-label="واحد محصول" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as ProductUnit, unitValue: e.target.value === 'none' ? '' : draft.unitValue })}>
                {UNIT_OPTIONS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
              {draft.unit !== 'none' && (
                <input className={inputCls} placeholder={draft.unit === 'kg' ? 'مثلاً ۱ یا ۰٫۵' : 'مثلاً ۸'} aria-label={draft.unit === 'kg' ? 'مقدار به کیلو' : 'تعداد'} inputMode="decimal" dir="ltr" value={draft.unitValue} onChange={(e) => setDraft({ ...draft, unitValue: faDigits(e.target.value) })} />
              )}
            </div>
            <p className="text-xs leading-6 text-muted-foreground sm:col-span-2 lg:col-span-3">بعد از افزودن، کارت محصول باز می‌شود تا عکس‌های گالری را آپلود کنید.</p>
            <button type="submit" className="flex items-center justify-center gap-1 rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream sm:col-span-2 lg:col-span-1"><Plus className="size-4" aria-hidden />افزودن</button>
          </form>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input className={cn(inputCls, 'ps-9')} placeholder="جستجوی نام محصول" aria-label="جستجوی محصول" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر دسته">
          {([{ id: 'all', short: 'همه' }, ...CATEGORIES] as { id: CategoryId | 'all'; short: string }[]).map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={cn('rounded-full px-3 py-1.5 text-xs font-bold', cat === c.id ? 'bg-cocoa text-cream' : 'bg-white')}>
              {c.short}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {list.map((p) => (
          <ProductCard key={p.id} product={p} open={openId === p.id} onToggle={() => setOpenId((cur) => (cur === p.id ? null : p.id))} upsertProduct={upsertProduct} deleteProduct={deleteProduct} />
        ))}
        {list.length === 0 && <p className="rounded-3xl bg-white p-8 text-center text-muted-foreground">محصولی پیدا نشد.</p>}
      </div>
    </div>
  )
}
