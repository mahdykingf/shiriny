'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BarChart3, Cake, ChevronDown, ClipboardList, Dices, Headset, Loader2, LogOut, Menu, Package, Plus, RefreshCw, Search, ShieldCheck, Store, Ticket, Trash2, Users, Wallet, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ORDER_STATUSES, STATUS_COLOR, STATUS_LABEL, readyMessage } from '@/lib/status'
import { persianDate, toFa, uid } from '@/lib/format'
import { cn } from '@/lib/utils'
import { lockScroll } from '@/lib/scroll-lock'
import type { BuilderOption, OptionGroup, Order, OrderStatus, Product } from '@/lib/types'

type OrderPatch = { status?: OrderStatus; rejectReason?: string; settlement?: { courier: number; overweight: number; adminDiscount: number; note?: string } }
import { Logo } from './logo'
import { PromoAdmin } from './promo-admin'
import { AdminUsers } from './admin-users'
import { AdminWallet } from './admin-wallet'
import { AdminStaff, PasswordDialog } from './admin-staff'
import type { Permission } from '@/lib/permissions'
import { AdminLucky } from './admin-lucky'
import { ImagePicker } from './image-picker'
import { ProductsTab } from './admin-products'
import { MoneyInput } from './money-input'
import { AdminSupport } from './admin-support'
import { InvoiceBreakdown } from './invoice-breakdown'
import { settlementTotal } from '@/lib/settlement'
import { PAYMENT_LABEL } from '@/lib/payment'
import { Toman } from '@/components/ui/toman'

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const POLL_MS = 10_000

/** همهٔ درخواست‌های مدیر: no-store + در صورت 401 به صفحهٔ ورود می‌رود */
function useAdminApi() {
  const router = useRouter()
  return useCallback(
    async (url: string, init?: RequestInit) => {
      const res = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...init?.headers } })
      if (res.status === 401) {
        router.replace('/admin/login')
        throw new Error('unauthorized')
      }
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: unknown } | null
        throw new Error(`HTTP ${res.status}${typeof j?.error === 'string' ? `: ${j.error}` : ''}`)
      }
      return res.json() as Promise<Record<string, unknown>>
    },
    [router],
  )
}

/** ذخیرهٔ دیبانس‌شدهٔ هر آیتم (تا با هر کلید یک درخواست نرود) */
function useDebouncedSave(save: (key: string, item: unknown) => Promise<void>) {
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const t = timers.current
    return () => t.forEach(clearTimeout)
  }, [])
  return useCallback(
    (key: string, item: unknown) => {
      clearTimeout(timers.current.get(key))
      timers.current.set(
        key,
        setTimeout(() => void save(key, item), 600),
      )
    },
    [save],
  )
}

function SettlementForm({ order, onSave }: { order: Order; onSave: (s: NonNullable<OrderPatch['settlement']>) => void }) {
  const cur = order.settlement
  const [courier, setCourier] = useState(cur?.courier ?? 0)
  const [overweight, setOverweight] = useState(cur?.overweight ?? 0)
  const [adminDiscount, setAdminDiscount] = useState(cur?.adminDiscount ?? 0)
  const [note, setNote] = useState(cur?.note ?? '')
  const isDelivery = order.delivery.method === 'delivery'
  const preview = settlementTotal(order, { courier: isDelivery ? courier : 0, overweight, adminDiscount })
  const invalid = preview < 0
  const due = Math.max(0, preview - order.paidOnline)
  const refund = Math.max(0, order.paidOnline - preview)
  const fieldCls = 'flex min-w-0 flex-col gap-1.5 text-xs font-bold'

  return (
    <form
      className="rounded-2xl border-2 border-dashed border-border p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!invalid) onSave({ courier: isDelivery ? courier : 0, overweight, adminDiscount, note: note.trim() || undefined })
      }}
    >
      <p className="mb-3 text-sm font-bold">تسویه نهایی (ریز هزینه‌ها)</p>
      <div className="grid items-start gap-x-4 gap-y-3 sm:grid-cols-3">
        <label className={fieldCls}>
          <span className="leading-5">هزینه پیک / ارسال</span>
          <MoneyInput allowEmpty disabled={!isDelivery} label="هزینه پیک" value={isDelivery ? courier : 0} onChange={(n) => setCourier(n ?? 0)} />
          {!isDelivery && <span className="text-[11px] font-normal leading-4 text-muted-foreground">تحویل حضوری؛ هزینه پیک ندارد</span>}
        </label>
        <label className={fieldCls}>
          <span className="leading-5">هزینه اضافه وزن کیک</span>
          <MoneyInput allowEmpty label="هزینه اضافه وزن" value={overweight} onChange={(n) => setOverweight(n ?? 0)} />
        </label>
        <label className={fieldCls}>
          <span className="leading-5">تخفیف فروشگاه</span>
          <MoneyInput allowEmpty label="تخفیف فروشگاه" value={adminDiscount} onChange={(n) => setAdminDiscount(n ?? 0)} />
        </label>
      </div>
      <label className="mt-4 flex flex-col gap-1.5 text-xs font-bold">
        <span className="leading-5">توضیح (روی فاکتور مشتری نمایش داده می‌شود)</span>
        <input className={inputCls} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: ۲۰۰ گرم اضافه وزن به‌دلیل تاپینگ بیشتر" />
      </label>
      <dl className="mt-4 grid gap-3 rounded-xl bg-muted p-3 text-xs sm:grid-cols-3">
        <div><dt className="text-muted-foreground">مبلغ نهایی</dt><dd className="mt-0.5 text-sm font-bold"><Toman value={preview} /></dd></div>
        <div><dt className="text-muted-foreground">پرداخت‌شده تا اینجا</dt><dd className="mt-0.5 text-sm font-bold"><Toman value={order.paidOnline} /></dd></div>
        <div><dt className="text-muted-foreground">{refund > 0 ? 'قابل بازگشت به مشتری' : 'مانده قابل دریافت'}</dt><dd className="mt-0.5 text-sm font-bold"><Toman value={refund > 0 ? refund : due} /></dd></div>
      </dl>
      {invalid && <p role="alert" className="mt-2 text-xs font-bold text-destructive">تخفیف از مبلغ سفارش بیشتر است.</p>}
      <button type="submit" disabled={invalid} className="mt-4 rounded-full bg-cocoa px-5 py-2 text-sm font-bold text-cream disabled:opacity-50">
        {order.settlement ? 'به‌روزرسانی تسویه' : 'ثبت تسویه نهایی'}
      </button>
    </form>
  )
}

function OrderRow({ order, onPatch, canReject, open, onToggle }: { order: Order; onPatch: (id: string, patch: OrderPatch) => void; canReject: boolean; open: boolean; onToggle: (id: string) => void }) {
  const locked = order.status === 'rejected'
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const reject = () => setRejecting(true)
  const confirmReject = () => {
    const r = reason.replace(/\s+/g, ' ').trim()
    if (r.length < 3) return
    onPatch(order.id, { status: 'rejected', rejectReason: r })
    setRejecting(false)
  }
  const panelId = `order-details-${order.id}`
  const itemsCount = order.items.reduce((n, i) => n + i.qty, 0)
  return (
    <article className={cn('rounded-2xl bg-white p-3 soft-shadow sm:p-4', open && 'ring-2 ring-butter')} data-testid="admin-order-card">
      {/* ردیف ۱: کد، وضعیت، نوع پرداخت و جمع مبلغ */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-bold tracking-wide" dir="ltr">{order.code}</p>
          <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', STATUS_COLOR[order.status])}>{STATUS_LABEL[order.status]}</span>
          {order.paymentMethod && (
            <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', order.paymentMethod === 'wallet' ? 'bg-mint/60' : 'bg-butter/70')} data-testid="order-pay-badge">
              {order.paymentMethod === 'wallet' ? <Wallet className="size-3.5" aria-hidden /> : <Store className="size-3.5" aria-hidden />}
              {PAYMENT_LABEL[order.paymentMethod]}
            </span>
          )}
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold">{order.delivery.method === 'delivery' ? 'پیک' : 'حضوری'}</span>
          {order.hasCake !== undefined && (
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', order.hasCake ? 'bg-candy/40' : 'bg-mint/50')}>{order.hasCake ? 'کیک • ≥ ۱ روز کاری' : 'تحویل همان‌روز ممکن'}</span>
          )}
        </div>
        <p className="shrink-0 text-sm font-bold"><Toman value={order.total} /></p>
      </div>

      {/* ردیف ۲: مشتری، تاریخ‌ها، تغییر سریع وضعیت و دکمهٔ جزئیات */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="min-w-0 text-xs leading-6 text-muted-foreground">
          <span className="font-bold text-foreground">{order.customer.name}</span> • <bdi>{order.customer.phone}</bdi> • ثبت {persianDate(order.createdAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} • تحویل {persianDate(order.delivery.date)}
          <span className="ms-1">• {toFa(itemsCount)} قلم</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {!locked && (order.status === 'pending' ? (
            <>
              <button type="button" onClick={() => onPatch(order.id, { status: 'baking' })} className="rounded-full bg-mint px-3 py-1.5 text-xs font-bold">تایید و ارسال به آشپزخانه</button>
              {canReject && <button type="button" onClick={reject} className="rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive">رد سفارش</button>}
            </>
          ) : (
            <select
              aria-label={`تغییر وضعیت سفارش ${order.code}`}
              className="rounded-xl border-2 border-border bg-white px-2.5 py-1.5 text-xs font-bold outline-none focus:border-cocoa"
              value={order.status}
              onChange={(e) => (e.target.value === 'rejected' ? reject() : onPatch(order.id, { status: e.target.value as OrderStatus }))}
            >
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s} disabled={s === 'rejected' && (order.status === 'shipped' || !canReject)}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          ))}
          <button
            type="button"
            onClick={() => onToggle(order.id)}
            aria-expanded={open}
            aria-controls={panelId}
            className="flex items-center gap-1 rounded-full bg-cocoa px-3 py-1.5 text-xs font-bold text-cream"
          >
            {locked ? 'جزئیات' : 'جزئیات و تسویه نهایی'}
            <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
          </button>
        </div>
      </div>

      {rejecting && (
        <div className="mt-3 rounded-2xl border-2 border-destructive/30 bg-destructive/5 p-4" role="group" aria-label="رد سفارش">
          <p className="text-sm font-bold">دلیل رد سفارش را برای مشتری بنویسید (همراه با عذرخواهی در صفحهٔ پیگیری او نمایش داده می‌شود)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['ظرفیت تولید در روز انتخابی شما تکمیل شده است', 'مواد اولیهٔ این سفارش موقتاً تمام شده است', 'امکان تحویل در تاریخ یا آدرس انتخابی وجود ندارد'].map((s) => (
              <button key={s} type="button" onClick={() => setReason(s)} className="rounded-full bg-white px-3 py-1 text-xs font-bold hover:bg-butter/50">{s}</button>
            ))}
          </div>
          <textarea
            className={cn(inputCls, 'mt-2 min-h-20')}
            aria-label="دلیل رد سفارش"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
          />
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            {order.paidOnline > 0 ? <>همهٔ مبلغ پرداخت‌شده (<Toman value={order.paidOnline} />) خودکار به کیف پول مشتری برمی‌گردد. </> : null}
            {order.kind === 'standard' ? 'موجودی اقلام هم به انبار برمی‌گردد. ' : null}
            این کار قابل بازگشت نیست.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={confirmReject} disabled={reason.trim().length < 3} className="rounded-full bg-destructive px-5 py-2 text-sm font-bold text-white disabled:opacity-50">تایید رد سفارش</button>
            <button type="button" onClick={() => setRejecting(false)} className="rounded-full bg-white px-5 py-2 text-sm font-bold">انصراف</button>
          </div>
        </div>
      )}

      {/* بخش تاشو: جزئیات، فاکتور و تسویه نهایی (فقط برای سفارش بازشده رندر می‌شود) */}
      {open && (
        <div id={panelId} className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          {order.delivery.method === 'delivery' && <p className="text-xs leading-6"><span className="font-bold">آدرس پیک:</span> {order.delivery.address}</p>}
          {order.paymentMethod === 'in_store' && order.status !== 'rejected' && order.remaining > 0 && (
            <p className="w-fit rounded-2xl bg-butter/60 px-3 py-2 text-xs font-bold">پرداخت در مغازه: <Toman value={order.remaining} /> هنگام تحویل از مشتری دریافت شود.</p>
          )}
          {order.status === 'ready' && (
            <div className="flex w-fit flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-mint/60 px-3 py-2 text-xs font-bold" data-testid="admin-ready-banner">
              <span>آماده تحویل: {readyMessage(order.delivery.method)}</span>
              {order.handoverCode && (
                <span>
                  کد تحویل (مشتری هنگام تحویل می‌خواند): <span className="money text-base tracking-[0.25em]" dir="ltr">{order.handoverCode}</span>
                </span>
              )}
            </div>
          )}
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {order.items.map((i) => (
              <li key={i.name} className="rounded-full bg-muted px-2.5 py-1">{i.name} × {toFa(i.qty)}</li>
            ))}
            {order.designSummary?.map((s) => (
              <li key={s} className="rounded-full bg-butter/50 px-2.5 py-1">{s}</li>
            ))}
          </ul>

          {order.design?.referenceId && (
            <a href={`/api/admin/ref/${order.design.referenceId}`} target="_blank" rel="noopener noreferrer" className="flex w-fit items-center gap-3 rounded-2xl bg-muted p-2 pe-4 text-xs font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/ref/${order.design.referenceId}`} alt="عکس مدل مشتری" className="size-16 rounded-xl object-cover" loading="lazy" />
              عکس مدل مشتری (برای بزرگ‌نمایی بزنید)
            </a>
          )}

          <InvoiceBreakdown order={order} />
          {order.promoDiscount && order.promoDiscount > 0 ? <p className="rounded-lg bg-mint/50 px-2 py-1 text-xs font-bold">کد تخفیف <span dir="ltr">{order.promoCode}</span>: <Toman value={order.promoDiscount} /></p> : null}
          {order.discount > 0 && <p className="rounded-lg bg-butter/60 px-2 py-1 text-xs font-bold">⚠ تخفیف امتیاز: <Toman value={order.discount} /> (قبل از تایید، اعتبار امتیاز مشتری را بررسی کنید)</p>}
          {order.stockRestoredAt && <p className="rounded-lg bg-mint/50 px-2 py-1 text-xs font-bold">موجودی اقلام این سفارش به انبار برگردانده شد.</p>}
          {order.walletUsed ? <p className="rounded-lg bg-mint/50 px-2 py-1 text-xs font-bold">پرداخت از کیف پول مشتری: <Toman value={order.walletUsed} /></p> : null}
          {order.rejectReason && <p className="rounded-lg bg-destructive/10 px-2 py-1 text-xs font-bold">دلیل رد (به مشتری نمایش داده شد): {order.rejectReason}</p>}
          {(order.refundedToWallet ?? 0) > 0 && <p className="rounded-lg bg-mint/50 px-2 py-1 text-xs font-bold">پرداخت‌شده به کیف پول مشتری برگشت: <Toman value={order.refundedToWallet ?? 0} /></p>}

          {!locked && <SettlementForm key={order.settlement?.at ?? 'new'} order={order} onSave={(settlement) => onPatch(order.id, { settlement })} />}
        </div>
      )}
    </article>
  )
}

const GROUPS: { id: OptionGroup; label: string; defaultMeta?: string }[] = [
  { id: 'base', label: 'پایه کیک' },
  { id: 'shape', label: 'شکل کیک (meta: round / square / rect)', defaultMeta: 'round' },
  { id: 'layers', label: 'طبقات', defaultMeta: '1' },
  { id: 'filling', label: 'فیلینگ' },
  { id: 'frosting', label: 'رویه' },
  { id: 'drip', label: 'دریپ' },
  { id: 'topping', label: 'تاپینگ', defaultMeta: 'ball' },
  { id: 'addon', label: 'لوازم جشن', defaultMeta: 'candle' },
]

function OptionsTab({ options, upsertOption, deleteOption }: { options: BuilderOption[]; upsertOption: (o: BuilderOption, immediate?: boolean) => void; deleteOption: (id: string) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {GROUPS.map((g) => (
        <section key={g.id} className="rounded-3xl bg-white p-5 soft-shadow">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl">{g.label}</h3>
            <button
              type="button"
              onClick={() => upsertOption({ id: uid('o_'), group: g.id, name: 'گزینه جدید', price: 0, color: '#d9a066', meta: g.defaultMeta }, true)}
              className="flex items-center gap-1 rounded-full bg-butter px-3 py-1.5 text-xs font-bold"
            >
              <Plus className="size-3.5" aria-hidden /> افزودن
            </button>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {options.filter((o) => o.group === g.id).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2">
                <ImagePicker compact label={`عکس ${o.name}`} value={o.image ?? ''} onChange={(image) => upsertOption({ ...o, image: image || undefined })} />
                <input type="color" aria-label={`رنگ ${o.name}`} value={o.color.startsWith('#') ? o.color : '#ffffff'} onChange={(e) => upsertOption({ ...o, color: e.target.value })} className="size-9 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent" />
                <input className={inputCls} aria-label="نام گزینه" value={o.name} onChange={(e) => upsertOption({ ...o, name: e.target.value })} />
                <span className="w-44"><MoneyInput label={`قیمت ${o.name}`} value={o.price} onChange={(n) => upsertOption({ ...o, price: n ?? 0 })} /></span>
                <button type="button" onClick={() => deleteOption(o.id)} className="rounded-full p-2 text-destructive hover:bg-destructive/10" aria-label={`حذف ${o.name}`}><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/**
 * ناوبری سمت راست (RTL): هر امکان یک آیتم مستقل و مجزاست و بخش‌ها فقط سرتیتر گروه‌بندی‌اند (قابل کلیک نیستند)؛
 * پس هیچ قابلیتی زیر دستهٔ اشتباه یا پشت زیرتب پنهان نمی‌ماند.
 * perm: هر آیتم فقط برای کسی نمایش داده می‌شود که حداقل یکی از این دسترسی‌ها را دارد؛ 'owner' = فقط مالک (سرور هم همین را اجرا می‌کند).
 * بخشی که هیچ آیتم مجازی ندارد نمایش داده نمی‌شود.
 */
type NavItem = { id: string; label: string; icon: LucideIcon; perm: readonly string[] }
const NAV = [
  { id: 's-sales', label: 'فروش', items: [{ id: 'orders', label: 'سفارش‌ها و تسویه', icon: ClipboardList, perm: ['orders'] }] },
  {
    id: 's-catalog',
    label: 'کاتالوگ',
    items: [
      { id: 'products', label: 'محصولات، موجودی و گالری', icon: Package, perm: ['products'] },
      { id: 'options', label: 'گزینه‌های استودیوی کیک', icon: Cake, perm: ['products'] },
    ],
  },
  {
    id: 's-customers',
    label: 'مشتریان',
    items: [
      { id: 'users', label: 'کاربران', icon: Users, perm: ['users', 'user_finance'] },
      { id: 'wallet', label: 'کیف پول', icon: Wallet, perm: ['wallet', 'user_finance'] },
    ],
  },
  {
    id: 's-marketing',
    label: 'بازاریابی',
    items: [
      { id: 'promos', label: 'کدهای تخفیف', icon: Ticket, perm: ['promos'] },
      { id: 'lucky', label: 'قرعه‌کشی و گردونه', icon: Dices, perm: ['lucky'] },
    ],
  },
  { id: 's-support', label: 'پشتیبانی', items: [{ id: 'support', label: 'تیکت‌ها و گفتگوی زنده', icon: Headset, perm: ['support'] }] },
  { id: 's-admin', label: 'مدیریت', items: [{ id: 'staff', label: 'همکاران و نظارت', icon: ShieldCheck, perm: ['owner'] }] },
] as const satisfies readonly { id: string; label: string; items: readonly NavItem[] }[]

type TabId = (typeof NAV)[number]['items'][number]['id']

/** فهرست آیتم‌های منو؛ هم در ستون ثابت دسکتاپ و هم در کشوی موبایل استفاده می‌شود */
function SideNav({ sections, tab, onSelect, pendingCount, showAnalytics }: {
  sections: { id: string; label: string; items: readonly NavItem[] }[]
  tab: TabId | null
  onSelect: (id: TabId) => void
  pendingCount: number
  showAnalytics: boolean
}) {
  const base = 'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-start text-sm font-bold transition-colors'
  return (
    <nav aria-label="بخش‌های پنل مدیریت" className="flex flex-col gap-5">
      {sections.map((s) => (
        <section key={s.id} aria-labelledby={`${s.id}-title`}>
          <h2 id={`${s.id}-title`} className="mb-1.5 px-3 text-[11px] font-bold text-muted-foreground">{s.label}</h2>
          <ul className="flex flex-col gap-1">
            {s.items.map((it) => {
              const active = tab === it.id
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(it.id as TabId)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(base, active ? 'bg-cocoa text-cream shadow-md' : 'text-cocoa hover:bg-butter/40')}
                  >
                    <it.icon className="size-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 leading-6">{it.label}</span>
                    {it.id === 'orders' && pendingCount > 0 && <span className="rounded-full bg-butter px-2 text-xs text-cocoa" aria-label={`${toFa(pendingCount)} سفارش منتظر تایید`}>{toFa(pendingCount)}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {showAnalytics && (
        <section aria-labelledby="s-reports-title">
          <h2 id="s-reports-title" className="mb-1.5 px-3 text-[11px] font-bold text-muted-foreground">گزارش‌ها</h2>
          <Link href="/admin/analytics" className={cn(base, 'bg-[#10141d] text-[#22e5ff] shadow-[0_0_18px_-6px_#22e5ff]')}>
            <BarChart3 className="size-5 shrink-0" aria-hidden /> <span className="flex-1 leading-6">داشبورد تحلیلی</span>
          </Link>
        </section>
      )}
    </nav>
  )
}

export type AdminMe = { username: string; name: string; owner: boolean; role: string; permissions: Permission[] }

export function AdminPanel({ me }: { me: AdminMe }) {
  const api = useAdminApi()
  const router = useRouter()
  const has = useCallback((p: Permission) => me.owner || me.permissions.includes(p), [me])
  const allowed = useCallback(
    (t: { perm: readonly string[] }) => ((t.perm as readonly string[]).includes('owner') ? me.owner : me.owner || t.perm.some((p) => me.permissions.includes(p as Permission))),
    [me],
  )
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter(allowed) })).filter((s) => s.items.length > 0)
  const flatItems = sections.flatMap((s) => s.items)
  const firstTab = (flatItems[0]?.id ?? 'orders') as TabId
  const [tab, setTab] = useState<TabId>(firstTab)
  // فقط آیتمی که کاربر به آن دسترسی دارد «فعال» حساب می‌شود (جلوی نمایش محتوای تب غیرمجاز با آدرس #hash گرفته می‌شود)
  const current = flatItems.find((t) => t.id === tab) ?? null
  const [query, setQuery] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  // بخش فعال در آدرس (#products) نگه داشته می‌شود تا با تازه‌سازی صفحه و دکمهٔ «بازگشت» مرورگر، ادمین سر جای خودش بماند
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace('#', '')
      const hit = flatItems.find((t) => t.id === h)
      if (hit) setTab(hit.id as TabId)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const selectTab = useCallback((id: TabId) => {
    setTab(id)
    setMenuOpen(false)
    try {
      window.history.replaceState(null, '', `#${id}`)
    } catch {
      /* نادیده گرفته می‌شود */
    }
    window.scrollTo?.({ top: 0 })
  }, [])

  // کشوی موبایل: Escape می‌بندد، اسکرول صفحه قفل می‌شود و با بزرگ‌شدن صفحه (دسکتاپ) خودکار بسته می‌شود
  useEffect(() => {
    if (!menuOpen) return
    const unlock = lockScroll()
    closeBtnRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    const mq = window.matchMedia('(min-width: 768px)')
    const onMq = () => mq.matches && setMenuOpen(false)
    document.addEventListener('keydown', onKey)
    mq.addEventListener('change', onMq)
    const btn = menuBtnRef.current
    return () => {
      unlock()
      document.removeEventListener('keydown', onKey)
      mq.removeEventListener('change', onMq)
      btn?.focus()
    }
  }, [menuOpen])
  const [pwOpen, setPwOpen] = useState(false)
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all')
  // آکاردئون سفارش‌ها: فقط یک سفارش هم‌زمان باز است؛ state اینجاست تا با تغییر وضعیت/تسویه (که کارت را دوباره می‌سازد) باز بماند
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  const toggleOrder = useCallback((id: string) => setOpenOrderId((cur) => (cur === id ? null : id)), [])
  const [orders, setOrders] = useState<Order[]>([])
  // صفحه‌های قدیمی‌تر که با «نمایش قدیمی‌تر» اضافه شده‌اند (پایش خودکار فقط صفحهٔ اول را تازه می‌کند)
  const [older, setOlder] = useState<Order[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [options, setOptions] = useState<BuilderOption[]>([])
  const [loaded, setLoaded] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const sigRef = useRef('')
  /** موجودی هر محصول در لحظهٔ آخرین خواندن از سرور (برای ذخیرهٔ تفاضلی؛ نگاه کنید به PUT /api/admin/catalog) */
  const stockBase = useRef<Record<string, number>>({})
  const loadOrders = useCallback(async (force = false) => {
    setRefreshing(true)
    try {
      // نظرسنجی سبک: فقط {n, sig}؛ فهرست کامل فقط وقتی چیزی تغییر کرده دریافت می‌شود
      if (!force && sigRef.current) {
        const head = (await api('/api/admin/orders?head=1')) as { sig: string }
        if (head.sig === sigRef.current) {
          setUpdatedAt(new Date())
          setError('')
          return
        }
      }
      const data = (await api('/api/admin/orders')) as { orders: Order[]; sig: string; hasMore?: boolean }
      sigRef.current = data.sig
      setOrders(data.orders)
      // اگر قدیمی‌ترها قبلاً بارگذاری شده‌اند، hasMore همان وضعیت صفحهٔ آخر آن‌هاست
      setOlder((cur) => {
        if (cur.length === 0) setHasMore(Boolean(data.hasMore))
        const ids = new Set(data.orders.map((o) => o.id))
        return cur.filter((o) => !ids.has(o.id))
      })
      setUpdatedAt(new Date())
      setError('')
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setError('اتصال به سرور برقرار نشد؛ تلاش دوباره خودکار انجام می‌شود.')
    } finally {
      setRefreshing(false)
    }
  }, [api])

  const loadCatalog = useCallback(async () => {
    if (!has('products')) return
    try {
      const data = (await api('/api/admin/catalog')) as { products: Product[]; options: BuilderOption[] }
      setProducts(data.products)
      setOptions(data.options)
      stockBase.current = Object.fromEntries(data.products.map((p) => [p.id, p.stock]))
    } catch {
      /* خطا در loadOrders نمایش داده می‌شود */
    }
  }, [api, has])

  // بارگذاری اولیه + polling هر ۱۰ ثانیه + تازه‌سازی هنگام برگشتن به تب
  useEffect(() => {
    void Promise.all([has('orders') ? loadOrders(true) : Promise.resolve(), loadCatalog()]).then(() => setLoaded(true))
    const tick = setInterval(() => document.visibilityState === 'visible' && has('orders') && void loadOrders(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && has('orders') && void loadOrders()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [loadOrders, loadCatalog, has])

  const loadMore = useCallback(async () => {
    const last = [...orders, ...older].at(-1)
    if (!last) return
    setLoadingMore(true)
    try {
      const data = (await api(`/api/admin/orders?before=${encodeURIComponent(last.createdAt)}`)) as { orders: Order[]; hasMore: boolean }
      setOlder((cur) => {
        const ids = new Set(cur.map((o) => o.id))
        return [...cur, ...data.orders.filter((o) => !ids.has(o.id))]
      })
      setHasMore(data.hasMore)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setError('دریافت سفارش‌های قدیمی‌تر انجام نشد.')
    } finally {
      setLoadingMore(false)
    }
  }, [api, orders, older])

  const patchOrder = useCallback(
    async (id: string, patch: OrderPatch) => {
      try {
        const data = (await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })) as { order: Order; stock?: { restored: number; skipped: number }; refund?: { amount: number; credited: boolean } }
        setOrders((cur) => cur.map((o) => (o.id === id ? data.order : o)))
        setOlder((cur) => cur.map((o) => (o.id === id ? data.order : o)))
        sigRef.current = ''
        setError('')
        if (data.stock) {
          // موجودی به دیتابیس برگشته؛ جدول انبار را هم تازه کن
          void loadCatalog()
          const refundText = data.refund?.amount ? (data.refund.credited ? ' مبلغ پرداخت‌شده به کیف پول مشتری برگشت.' : ' ⚠ بازگشت وجه به کیف پول انجام نشد؛ در تب «کیف پول» دستی شارژ کنید.') : ''
          setNotice((data.stock.restored > 0 ? `سفارش رد شد و موجودی ${toFa(data.stock.restored)} قلم به انبار برگشت.${data.stock.skipped > 0 ? ` (${toFa(data.stock.skipped)} محصول دیگر در انبار نیست.)` : ''}` : 'سفارش رد شد.') + refundText)
        } else if (data.refund) {
          setNotice('سفارش رد شد.' + (data.refund.amount ? (data.refund.credited ? ' مبلغ پرداخت‌شده به کیف پول مشتری برگشت.' : ' ⚠ بازگشت وجه به کیف پول انجام نشد؛ در تب «کیف پول» دستی شارژ کنید.') : ''))
        } else setNotice(patch.settlement ? 'تسویه نهایی ثبت شد.' : '')
      } catch (e) {
        if ((e as Error).message !== 'unauthorized') setError('ذخیرهٔ تغییر سفارش انجام نشد (ممکن است سفارش قبلاً ردشده، تحویل‌شده یا هم‌زمان تغییر کرده باشد). تازه‌سازی کنید.')
      }
    },
    [api, loadCatalog],
  )

  const saveItem = useCallback(
    async (key: string, item: unknown) => {
      const kind = key.startsWith('p:') ? 'product' : 'option'
      try {
        const pid = kind === 'product' ? (item as Product).id : ''
        const payload = kind === 'product' ? { kind, item, stockBase: stockBase.current[pid] } : { kind, item }
        const res = (await api('/api/admin/catalog', { method: 'PUT', body: JSON.stringify(payload) })) as { item?: { id: string; image?: string; stock?: number } }
        if (kind === 'product' && typeof res.item?.stock === 'number') {
          // موجودی واقعی دیتابیس (ممکن است بین ویرایش‌ها تغییر کرده باشد)؛ پایه و نمایش را هم‌گام کن
          const real = res.item.stock
          stockBase.current[pid] = real
          setProducts((cur) => cur.map((x) => (x.id === pid && x.stock !== real ? { ...x, stock: real } : x)))
        }
        // تصویر آپلودشده سمت سرور به آدرس کوتاه تبدیل می‌شود؛ state محلی را سبک کن (فقط فیلد image)
        const saved = res.item
        if (saved?.image && !saved.image.startsWith('data:')) {
          const swap = <T extends { id: string; image?: string }>(cur: T[]) => cur.map((x) => (x.id === saved.id && x.image?.startsWith('data:') ? { ...x, image: saved.image } : x))
          if (kind === 'product') setProducts(swap)
          else setOptions(swap)
        }
        setError('')
      } catch (e) {
        if ((e as Error).message !== 'unauthorized') setError('ذخیرهٔ تغییرات انجام نشد. دوباره تلاش کنید.')
      }
    },
    [api],
  )
  const debounced = useDebouncedSave(saveItem)

  const upsertProduct = useCallback(
    (p: Product, immediate = false) => {
      setProducts((cur) => (cur.some((x) => x.id === p.id) ? cur.map((x) => (x.id === p.id ? p : x)) : [...cur, p]))
      if (immediate) void saveItem('p:' + p.id, p)
      else debounced('p:' + p.id, p)
    },
    [saveItem, debounced],
  )
  const upsertOption = useCallback(
    (o: BuilderOption, immediate = false) => {
      setOptions((cur) => (cur.some((x) => x.id === o.id) ? cur.map((x) => (x.id === o.id ? o : x)) : [...cur, o]))
      if (immediate) void saveItem('o:' + o.id, o)
      else debounced('o:' + o.id, o)
    },
    [saveItem, debounced],
  )
  const remove = useCallback(
    async (kind: 'product' | 'option', id: string) => {
      if (kind === 'product') setProducts((cur) => cur.filter((p) => p.id !== id))
      else setOptions((cur) => cur.filter((o) => o.id !== id))
      try {
        await api('/api/admin/catalog', { method: 'DELETE', body: JSON.stringify({ kind, id }) })
      } catch {
        setError('حذف انجام نشد؛ صفحه را تازه کنید.')
      }
    },
    [api],
  )

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' })
    router.replace('/admin/login')
    router.refresh()
  }

  if (!loaded) return <main className="flex min-h-app items-center justify-center bg-cream"><Loader2 className="size-8 animate-spin" aria-label="در حال بارگذاری" /></main>

  const allOrders = [...orders, ...older]
  const needle = query.trim().toLowerCase().replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  const matches = (o: Order) => needle === '' || o.code.toLowerCase().includes(needle) || o.customer.name.toLowerCase().includes(needle) || o.customer.phone.includes(needle)
  const searched = allOrders.filter(matches)
  const shown = filter === 'all' ? searched : searched.filter((o) => o.status === filter)
  const countOf = (st: OrderStatus | 'all') => (st === 'all' ? searched.length : searched.filter((o) => o.status === st).length)
  const pendingCount = orders.filter((o) => o.status === 'pending').length

  return (
    <main className="min-h-app bg-cream">
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b-2 border-butter bg-white px-3 md:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <button
            ref={menuBtnRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-muted md:hidden"
            aria-label="باز کردن منوی پنل"
            aria-expanded={menuOpen}
            aria-controls="admin-drawer"
          >
            <Menu className="size-5" aria-hidden />
            {pendingCount > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-butter px-1.5 text-[10px] font-bold text-cocoa">{toFa(pendingCount)}</span>}
          </button>
          <Logo />
        </div>
        <div className="flex items-center gap-2 text-sm sm:gap-3">
          <span className="hidden lg:inline">سلام، <strong>{me.name}</strong> <span className="rounded-full bg-butter px-2 py-0.5 text-xs font-bold">{me.role}</span></span>
          <button
            type="button"
            onClick={() => void Promise.all([has('orders') ? loadOrders(true) : Promise.resolve(), loadCatalog()])}
            className="flex items-center gap-2 rounded-full bg-muted px-3 py-2"
            aria-label="تازه‌سازی داده‌ها از سرور"
          >
            <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden />
            <span className="hidden lg:inline">تازه‌سازی</span>
            {updatedAt && <span className="hidden text-xs font-normal text-muted-foreground xl:inline" suppressHydrationWarning>{updatedAt.toLocaleTimeString('fa-IR')}</span>}
          </button>
          {!me.owner && (
            <button type="button" onClick={() => setPwOpen(true)} className="hidden rounded-full bg-muted px-3 py-2 sm:inline">تغییر رمز</button>
          )}
          <Link href="/" className="hidden rounded-full bg-muted px-3 py-2 sm:inline">مشاهده سایت</Link>
          <button type="button" onClick={logout} className="flex items-center gap-1 rounded-full bg-cocoa px-3 py-2 text-cream">
            <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">خروج</span>
            <span className="sr-only sm:hidden">خروج</span>
          </button>
        </div>
      </header>

      {/* RTL: اولین فرزند flex در سمت راست قرار می‌گیرد؛ پس ستون منو سمت راست و محتوا سمت چپ آن است */}
      <div className="flex items-start">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-e border-border bg-white/70 p-4 md:block lg:w-72" aria-label="منوی امکانات">
          <SideNav sections={sections} tab={current?.id as TabId | null} onSelect={selectTab} pendingCount={pendingCount} showAnalytics={has('analytics')} />
        </aside>

        {menuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" tabIndex={-1} aria-label="بستن منو" className="absolute inset-0 bg-cocoa/50" onClick={() => setMenuOpen(false)} />
            <div
              id="admin-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="منوی پنل مدیریت"
              className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl animate-in slide-in-from-right duration-200"
            >
              <div className="flex items-center justify-between border-b border-border p-4">
                <p className="text-sm">سلام، <strong>{me.name}</strong> <span className="rounded-full bg-butter px-2 py-0.5 text-xs font-bold">{me.role}</span></p>
                <button ref={closeBtnRef} type="button" onClick={() => setMenuOpen(false)} className="flex size-9 items-center justify-center rounded-full bg-muted" aria-label="بستن منو">
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <SideNav sections={sections} tab={current?.id as TabId | null} onSelect={selectTab} pendingCount={pendingCount} showAnalytics={has('analytics')} />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border p-4 text-sm">
                <Link href="/" className="rounded-full bg-muted px-3 py-2">مشاهده سایت</Link>
                {!me.owner && (
                  <button type="button" onClick={() => { setMenuOpen(false); setPwOpen(true) }} className="rounded-full bg-muted px-3 py-2">تغییر رمز</button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="mx-auto max-w-6xl px-4 py-6">
        {pwOpen && <PasswordDialog api={api} onClose={() => setPwOpen(false)} />}
        {notice && <p role="status" className="mb-4 rounded-2xl bg-mint/50 p-3 text-sm font-medium">{notice}</p>}
        {error && <p role="alert" className="mb-4 rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

        {!current && (
          <div className="rounded-3xl bg-white p-8 text-center leading-8 text-muted-foreground" role="status">
            برای حساب شما هنوز بخشی از پنل فعال نشده است. برای دریافت دسترسی با مالک فروشگاه هماهنگ کنید.
            {has('analytics') && <> داشبورد تحلیلی از منوی کناری در دسترس است.</>}
          </div>
        )}
        {current?.id === 'orders' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-52 flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input className={cn(inputCls, 'ps-9')} placeholder="جستجو: کد پیگیری، نام یا موبایل" aria-label="جستجوی سفارش" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر وضعیت سفارش">
                {(['all', ...ORDER_STATUSES] as const).map((st) => (
                  <button key={st} type="button" aria-pressed={filter === st} onClick={() => setFilter(st)} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold', filter === st ? 'bg-cocoa text-cream' : 'bg-white')}>
                    {st === 'all' ? 'همه' : STATUS_LABEL[st]}
                    <span className={cn('rounded-full px-1.5 text-[10px]', filter === st ? 'bg-butter text-cocoa' : 'bg-muted')}>{toFa(countOf(st))}</span>
                  </button>
                ))}
              </div>
            </div>
            {shown.length === 0 && <p className="rounded-3xl bg-white p-8 text-center text-muted-foreground">سفارشی وجود ندارد.</p>}
            {shown.map((o) => <OrderRow key={o.id + o.status + o.total + (o.settlement?.at ?? '')} order={o} onPatch={patchOrder} canReject={has('orders_reject')} open={openOrderId === o.id} onToggle={toggleOrder} />)}
            {hasMore && (
              <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="mx-auto flex items-center gap-2 rounded-full border-2 border-cocoa px-6 py-2.5 text-sm font-bold disabled:opacity-60">
                {loadingMore && <Loader2 className="size-4 animate-spin" aria-hidden />} نمایش سفارش‌های قدیمی‌تر
              </button>
            )}
          </div>
        )}
        {current?.id === 'products' && <ProductsTab products={products} upsertProduct={upsertProduct} deleteProduct={(id) => void remove('product', id)} />}
        {current?.id === 'promos' && <PromoAdmin api={api} />}
        {current?.id === 'users' && <AdminUsers api={api} canFinance={has('user_finance')} />}
        {current?.id === 'wallet' && <AdminWallet api={api} canAdjust={has('wallet')} />}
        {current?.id === 'staff' && me.owner && <AdminStaff api={api} />}
        {current?.id === 'lucky' && <AdminLucky api={api} />}
        {current?.id === 'support' && <AdminSupport api={api} owner={me.owner} />}
        {current?.id === 'options' && <OptionsTab options={options} upsertOption={upsertOption} deleteOption={(id) => void remove('option', id)} />}
          </div>
        </div>
      </div>
    </main>
  )
}
