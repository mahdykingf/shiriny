'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Check, KeyRound, Loader2, LogIn, PackageSearch, Star, Store, Wallet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { POINT_VALUE, WELCOME_POINTS } from '@/lib/seed'
import { STATUS_COLOR, STATUS_FLOW, STATUS_LABEL, readyMessage } from '@/lib/status'
import { isValidMobile, normalizePhone, persianDate, toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { MyOrderRef, Order } from '@/lib/types'
import { InvoiceBreakdown } from './invoice-breakdown'
import { Toman } from '@/components/ui/toman'

function OrderCard({ order }: { order: Order }) {
  const stepIndex = STATUS_FLOW.indexOf(order.status)
  const owes = order.finalBalanceSet && order.remaining > 0

  return (
    <article className="rounded-[2rem] bg-white p-5 soft-shadow md:p-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-2xl tracking-wide" dir="ltr">{order.code}</p>
          <p className="text-sm text-muted-foreground">
            {order.kind === 'custom' ? 'کیک سفارشی' : 'سفارش فروشگاه'} • تحویل {persianDate(order.delivery.date)} •{' '}
            {order.delivery.method === 'delivery' ? 'ارسال با پیک' : 'تحویل حضوری'}
          </p>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-sm font-bold', STATUS_COLOR[order.status])}>{STATUS_LABEL[order.status]}</span>
      </header>

      {order.status === 'rejected' && (
        <div className="mt-5 rounded-3xl bg-destructive/5 p-5 ring-1 ring-destructive/20" role="group" aria-label="رد سفارش">
          <p className="font-bold">با عرض پوزش، سفارش شما انجام نشد.</p>
          {order.rejectReason && (
            <p className="mt-2 text-sm leading-7">
              <span className="font-bold">دلیل: </span>
              {order.rejectReason}
            </p>
          )}
          {(order.refundedToWallet ?? 0) > 0 && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-mint/60 p-3 text-sm leading-7">
              <Wallet className="mt-1 size-4 shrink-0" aria-hidden />
              <span>
                <Toman value={order.refundedToWallet ?? 0} /> از مبلغ پرداخت‌شدهٔ شما به کیف پولتان برگشت داده شد و برای سفارش بعدی قابل استفاده است.{' '}
                <Link href="/wallet" className="font-bold underline underline-offset-4">دیدن کیف پول</Link>
              </span>
            </p>
          )}
          <p className="mt-3 text-xs leading-6 text-muted-foreground">از صبوری و اعتمادتان سپاسگزاریم؛ خوشحال می‌شویم دوباره به شما خدمت کنیم.</p>
        </div>
      )}

      {order.status !== 'rejected' && (
        <ol className="mt-6 grid grid-cols-4 gap-2">
          {STATUS_FLOW.map((s, i) => (
            <li key={s} className="flex min-w-0 flex-col items-center gap-2 break-words text-center text-[11px] leading-5 sm:text-xs">
              <span className={cn('flex size-9 items-center justify-center rounded-full border-2', i <= stepIndex ? 'border-cocoa bg-cocoa text-cream' : 'border-border')}>
                {i < stepIndex ? <Check className="size-4" aria-hidden /> : toFa(i + 1)}
              </span>
              <span className={i <= stepIndex ? 'font-bold' : 'text-muted-foreground'}>{STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}

      {order.status === 'ready' && (
        <div className="mt-6 rounded-3xl border-2 border-dashed border-cocoa/40 bg-mint/40 p-5 text-center" role="group" aria-label="آماده تحویل">
          <p className="flex items-center justify-center gap-2 text-sm font-bold leading-7" data-testid="ready-message">
            <KeyRound className="size-4 shrink-0" aria-hidden /> {readyMessage(order.delivery.method)}
          </p>
          {order.handoverCode && (
            <>
              <p className="money mt-2 font-display text-5xl tracking-[0.3em] ps-[0.3em]" dir="ltr" data-testid="handover-code" aria-label={`کد تحویل ${order.handoverCode.split('').join(' ')}`}>
                {order.handoverCode}
              </p>
              <p className="mt-3 text-sm font-bold leading-7">در هنگام تحویل این کد را بخوانید</p>
              <p className="text-xs leading-6 text-muted-foreground">نیازی به گفتن نام و مشخصات نیست؛ کد را فقط به تحویل‌دهنده بگویید.</p>
            </>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <ul className="space-y-1 text-sm">
          {order.items.map((it) => (
            <li key={it.name} className="flex justify-between">
              <span>{it.name} × {toFa(it.qty)}</span>
            </li>
          ))}
          {order.designSummary?.map((s) => (
            <li key={s} className="text-xs text-muted-foreground">• {s}</li>
          ))}
        </ul>
        <InvoiceBreakdown order={order} />
      </div>

      {order.paymentMethod && order.status !== 'rejected' && (
        <p className="mt-5 flex items-start gap-2 rounded-2xl bg-mint/40 p-3 text-sm leading-7" data-testid="payment-note">
          {order.paymentMethod === 'wallet' ? <Wallet className="mt-1 size-4 shrink-0" aria-hidden /> : <Store className="mt-1 size-4 shrink-0" aria-hidden />}
          <span>
            {order.paymentMethod === 'wallet' ? (
              <>پرداخت با کیف پول: <Toman value={order.walletUsed ?? order.paidOnline} /> از کیف پول شما کسر شده است.</>
            ) : (
              <>پرداخت در مغازه: <Toman value={order.remaining} /> را هنگام تحویل در مغازه پرداخت می‌کنید.</>
            )}
          </span>
        </p>
      )}

      {owes && order.status !== 'rejected' && (
        <p className="mt-3 rounded-2xl bg-butter/50 p-3 text-sm leading-7">
          مانده حساب <Toman value={order.remaining} /> است؛ این مبلغ را هنگام تحویل در مغازه پرداخت کنید یا با شایسته هماهنگ کنید.
        </p>
      )}
    </article>
  )
}

async function lookup(refs: MyOrderRef[]): Promise<Order[]> {
  const res = await fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({ refs }),
  })
  if (!res.ok) throw new Error('lookup failed')
  return ((await res.json()) as { orders: Order[] }).orders
}

export function OrderTracker() {
  const { points, user, hydrated, myOrders, profile, rememberOrder, reversePoints, refreshWallet } = useStore()
  const params = useSearchParams()
  const [code, setCode] = useState(params.get('code') ?? '')
  const [phone, setPhone] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  // شمارهٔ موبایل را (پس از mount) از پروفایل پر کن
  useEffect(() => {
    if (hydrated && !phone) setPhone(user?.phone ?? profile.phone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  // سفارش‌های ثبت‌شده در همین دستگاه را از سرور بگیر (وضعیت زنده)
  const refKey = myOrders.map((o) => o.code).join(',')
  const loadMine = useCallback(async () => {
    if (myOrders.length === 0) return
    try {
      const found = await lookup(myOrders.slice(0, 10))
      setOrders((prev) => {
        const extra = prev.filter((p) => !found.some((f) => f.code === p.code))
        return [...found, ...extra].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      })
      found.filter((o) => o.status === 'rejected' && o.pointsEarned > 0).forEach(reversePoints)
      // سفارش ردشده ⇒ پول به کیف پول برگشته؛ موجودی هدر تازه شود
      if (found.some((o) => o.status === 'rejected' && (o.refundedToWallet ?? 0) > 0)) void refreshWallet()
    } catch {
      setMessage('دریافت وضعیت سفارش‌ها ممکن نشد. اتصال اینترنت را بررسی کنید.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey])

  useEffect(() => {
    if (!hydrated) return
    void loadMine()
    const t = setInterval(() => document.visibilityState === 'visible' && void loadMine(), 30_000)
    return () => clearInterval(t)
  }, [hydrated, loadMine])

  async function search(e: React.FormEvent) {
    e.preventDefault()
    setMessage('')
    const ref = { code: code.trim(), phone: normalizePhone(phone) }
    if (!ref.code || !isValidMobile(ref.phone)) return setMessage('کد پیگیری و شمارهٔ موبایل ثبت‌شده در سفارش (۱۱ رقم) را وارد کنید.')
    setLoading(true)
    try {
      const found = await lookup([ref])
      if (found.length === 0) return setMessage('سفارشی با این کد و شماره پیدا نشد. مطمئن شوید همان شمارهٔ زمان ثبت سفارش را وارد کرده‌اید.')
      rememberOrder({ code: found[0].code, phone: ref.phone })
      setOrders((prev) => [found[0], ...prev.filter((o) => o.code !== found[0].code)])
    } catch {
      setMessage('خطا در ارتباط با سرور؛ دوباره تلاش کنید.')
    } finally {
      setLoading(false)
    }
  }

  const inputCls = 'rounded-2xl border-2 border-border bg-white px-4 py-3 font-normal outline-none focus:border-cocoa'

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-[320px_1fr]">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-28 lg:self-start">
        <div className="rounded-[2rem] bg-gradient-to-br from-butter to-peach p-6 soft-shadow">
          <Star className="size-8 fill-cocoa" aria-hidden />
          <p className="mt-3 text-sm font-bold">باشگاه مشتریان شایسته</p>
          {user ? (
            <>
              <p className="font-display text-5xl">{hydrated ? toFa(points) : '—'}</p>
              <p className="text-sm">امتیاز = <Toman value={points * POINT_VALUE} /> تخفیف</p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-3xl leading-snug">{toFa(WELCOME_POINTS)} امتیاز هدیه منتظر شماست</p>
              <Link href="/login" className="mt-3 inline-flex items-center gap-2 rounded-full bg-cocoa px-5 py-2.5 text-sm font-bold text-cream">
                <LogIn className="size-4" aria-hidden /> ورود / ثبت‌نام
              </Link>
            </>
          )}
          <p className="mt-4 text-xs leading-6">
            با هر ۱۰ هزار تومان خرید ۱ امتیاز، و برای هر طرح کیک سفارشی ۵۰ امتیاز هدیه بگیرید. تا ۳۰٪ مبلغ هر سفارش را با امتیاز پرداخت کنید.
          </p>
        </div>

        <form onSubmit={search} className="flex flex-col gap-3 rounded-[2rem] bg-white p-5 text-sm font-bold soft-shadow" noValidate>
          <label className="flex flex-col gap-2">
            کد پیگیری
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SH-7KQ2-M9XD" dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} className={cn(inputCls, 'text-end')} />
          </label>
          <label className="flex flex-col gap-2">
            شمارهٔ موبایل سفارش
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="۰۹۱۲۳۴۵۶۷۸۹" dir="ltr" inputMode="tel" autoComplete="tel" className={cn(inputCls, 'text-end')} />
          </label>
          <button type="submit" disabled={loading} className="flex items-center justify-center gap-2 rounded-full bg-cocoa py-3 text-cream disabled:opacity-60">
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PackageSearch className="size-4" aria-hidden />} پیگیری
          </button>
          {message && <p role="alert" className="text-xs font-medium leading-6 text-destructive">{message}</p>}
        </form>
      </aside>

      <div className="flex flex-col gap-5">
        {hydrated && orders.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-white p-10 text-center soft-shadow">
            <PackageSearch className="size-14" aria-hidden />
            <p className="leading-7 text-muted-foreground">برای دیدن وضعیت سفارش، کد پیگیری و شمارهٔ موبایل را وارد کنید. سفارش‌هایی که از همین دستگاه ثبت کرده‌اید خودکار نمایش داده می‌شوند.</p>
            <Link href="/#shop" className="rounded-full bg-cocoa px-6 py-3 font-bold text-cream">رفتن به فروشگاه</Link>
          </div>
        )}
        {orders.map((o) => (
          <OrderCard key={o.code} order={o} />
        ))}
      </div>
    </div>
  )
}
