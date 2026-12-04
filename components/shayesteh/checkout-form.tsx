'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Copy, Loader2, Lock, Star, Store, Ticket, Truck, Wallet, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { DEPOSIT_PERCENT, MIN_ORDER, POINT_VALUE, WELCOME_POINTS, calcDeposit } from '@/lib/seed'
import { isValidMobile, normalizePhone, persianDate, toFa, toman } from '@/lib/format'
import { normalizePromoCode } from '@/lib/promo'
import { cn } from '@/lib/utils'
import type { CakeDesign, Order } from '@/lib/types'
import { DeliveryCalendar } from './delivery-calendar'
import { COURIER_ENABLED } from '@/lib/flags'
import { checkDeliveryDate, orderNeedsLeadTime } from '@/lib/delivery'
import { track } from '@/lib/analytics-client'
import { MoneyText, Toman } from '@/components/ui/toman'
import { POINTS_ENABLED } from '@/lib/flags'
import { walletCovers } from '@/lib/payment'

type Props = {
  kind: 'standard' | 'custom'
  /** مبلغ تخمینی برای نمایش؛ قیمت نهایی را سرور از روی دیتابیس محاسبه می‌کند */
  subtotal: number
  /** فقط برای کیک سفارشی؛ سفارش فروشگاهی از سبد خرید ساخته می‌شود */
  design?: CakeDesign
  onPlaced?: (order: Order) => void
}

export function CheckoutForm({ kind, subtotal, design, onPlaced }: Props) {
  const { points, profile, user, users, placeOrder, cart, products, walletBalance, refreshWallet } = useStore()
  // کاربری که هنگام ثبت‌نام قوانین را پذیرفته، دوباره تیک نمی‌زند
  const alreadyAccepted = Boolean(user && users[user.phone]?.termsAcceptedAt)
  const [terms, setTerms] = useState(false)
  const [sms, setSms] = useState(false)
  // قانون زمان تحویل: هر کیک (دستهٔ cakes یا کیک سفارشی) ⇒ حداقل یک روز کاری؛ بقیه ⇒ امکان تحویل همان روز
  const leadTime = useMemo(
    () => orderNeedsLeadTime({ kind, categories: cart.flatMap((l) => products.find((p) => p.id === l.productId)?.category ?? []) }),
    [kind, cart, products],
  )
  useEffect(() => track('checkout_start', { path: kind === 'custom' ? '/studio' : '/cart' }), [kind])
  const [name, setName] = useState(user?.name ?? profile.name)
  const [phone, setPhone] = useState(user?.phone ?? profile.phone)
  const [method, setMethod] = useState<'delivery' | 'pickup'>('pickup') // با COURIER_ENABLED=false هرگز delivery نمی‌شود
  const [address, setAddress] = useState('')
  const [date, setDate] = useState('')
  const [usePoints, setUsePoints] = useState(false)
  // فقط دو روش پرداخت فعال است. پیش‌فرض «پرداخت در مغازه» است تا بدون انتخاب آگاهانهٔ مشتری پولی از کیف پول کسر نشود.
  const [payMethod, setPayMethod] = useState<'wallet' | 'in_store'>('in_store')
  // کد تخفیف: پیش‌نمایش از سرور (POST /api/promo)؛ مبلغ نهایی را باز هم سرور هنگام ثبت سفارش حساب می‌کند
  const [promoInput, setPromoInput] = useState('')
  const [promo, setPromo] = useState<{ code: string; discount: number; label: string } | null>(null)
  const [promoMsg, setPromoMsg] = useState('')
  const [promoBusy, setPromoBusy] = useState(false)
  const [error, setError] = useState('')
  const [paying, setPaying] = useState(false)
  const [placed, setPlaced] = useState<Order | null>(null)
  const [copied, setCopied] = useState(false)
  // تا زمانی که سفارش موفق نشده، همان شناسه برای هر تلاش مجدد ارسال می‌شود (idempotency)
  const [requestId] = useState(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : ''))

  const promoDiscount = promo?.discount ?? 0
  const afterPromo = subtotal - promoDiscount
  const maxRedeemable = POINTS_ENABLED ? Math.min(points, Math.floor((afterPromo * 0.3) / POINT_VALUE)) : 0
  const pointsUsed = usePoints ? maxRedeemable : 0
  const discount = pointsUsed * POINT_VALUE
  const total = afterPromo - discount
  const payNow = kind === 'custom' ? calcDeposit(total) : total
  const remaining = total - payNow
  const belowMin = subtotal < MIN_ORDER
  // کیف پول فقط برای کاربر واردشده و وقتی شمارهٔ سفارش همان شمارهٔ حساب اوست (سرور هم همین را با کوکی نشست بررسی می‌کند)
  const walletOwner = Boolean(user && normalizePhone(phone) === user.phone)
  const walletEnough = walletOwner && walletCovers(walletBalance, payNow)
  const walletOk = payMethod !== 'wallet' || walletEnough
  const walletUsed = payMethod === 'wallet' ? payNow : 0

  // موجودی تازهٔ کیف پول هنگام باز شدن فرم (برای نمایش درست و جلوگیری از خطای «موجودی کافی نیست»)
  useEffect(() => {
    if (user) void refreshWallet()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.phone])

  async function checkPromo(code: string, silent = false) {
    const c = normalizePromoCode(code)
    if (c.length < 3) return setPromoMsg('کد تخفیف را وارد کنید.')
    setPromoBusy(true)
    if (!silent) setPromoMsg('')
    try {
      const res = await fetch('/api/promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ code: c, subtotal, kind, phone: normalizePhone(phone) }),
      })
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; discount?: number; label?: string; message?: string }
      if (d.ok && d.code && typeof d.discount === 'number') {
        setPromo({ code: d.code, discount: d.discount, label: d.label ?? '' })
        setPromoMsg('')
        setPromoInput('')
      } else {
        setPromo(null)
        setPromoMsg(d.message ?? 'کد تخفیف معتبر نیست.')
      }
    } catch {
      setPromoMsg('بررسی کد انجام نشد؛ اتصال اینترنت را بررسی کنید.')
    } finally {
      setPromoBusy(false)
    }
  }

  // اگر جمع سبد بعد از اعمال کد تغییر کرد (مثلاً مبلغ تخفیف درصدی)، دوباره از سرور بررسی می‌شود
  useEffect(() => {
    if (promo) void checkPromo(promo.code, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (paying) return
    const normalizedPhone = normalizePhone(phone)
    if (subtotal < MIN_ORDER) return setError(`حداقل مبلغ خرید ${toman(MIN_ORDER)} است.`)
    if (name.trim().length < 2) return setError('لطفاً نام خود را وارد کنید.')
    if (!isValidMobile(normalizedPhone)) return setError('شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.')
    if (!date) return setError('لطفاً تاریخ تحویل را انتخاب کنید.')
    const when = checkDeliveryDate(date, { leadTime })
    if (!when.ok) return setError(when.message)
    if (method === 'delivery' && !COURIER_ENABLED) return setError('ارسال با پیک فعلاً غیرفعال است؛ فقط تحویل حضوری از مغازه امکان‌پذیر است.')
    if (method === 'delivery' && address.trim().length < 8) return setError('لطفاً آدرس کامل را وارد کنید.')
    if (subtotal <= 0) return setError('سبد شما خالی است.')
    if (!alreadyAccepted && !terms) return setError('برای ثبت سفارش باید قوانین و حریم خصوصی را بپذیرید.')
    if (payMethod === 'wallet' && !walletOk) {
      return setError(walletOwner ? `موجودی کیف پول برای این سفارش کافی نیست (${toman(walletBalance ?? 0)}). «پرداخت در مغازه» را انتخاب کنید.` : 'برای پرداخت با کیف پول ابتدا وارد حساب خود شوید.')
    }
    setError('')
    setPaying(true)
    try {
      // سفارش واقعاً به سرور (POST /api/orders) ارسال و در دیتابیس ذخیره می‌شود
      const order = await placeOrder({
        kind,
        design,
        delivery: { method, date, address: method === 'delivery' ? address.trim() : undefined },
        customer: { name: name.trim(), phone: normalizedPhone },
        pointsUsed,
        paymentMethod: payMethod,
        promoCode: promo?.code,
        requestId: requestId || undefined,
        consent: { terms: true, sms: sms ? true : undefined },
      })
      setPlaced(order)
      onPlaced?.(order)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت سفارش انجام نشد.')
    } finally {
      setPaying(false)
    }
  }

  if (placed) {
    return (
      <div className="flex flex-col items-center rounded-[2rem] bg-secondary p-8 text-center">
        <CheckCircle2 className="size-16 text-cocoa" aria-hidden />
        <h3 className="mt-4 font-display text-3xl">سفارش شما ثبت شد</h3>
        <p className="mt-2 text-sm text-muted-foreground">کد پیگیری شما (آن را نگه دارید؛ برای پیگیری به همراه شمارهٔ موبایل لازم است):</p>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(placed.code).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }}
          className="mt-2 flex items-center gap-2 rounded-2xl border-2 border-dashed border-cocoa/40 bg-white px-5 py-3 font-display text-3xl tracking-widest"
          dir="ltr"
          aria-label={`کپی کد پیگیری ${placed.code}`}
        >
          {placed.code}
          <Copy className="size-5 text-muted-foreground" aria-hidden />
        </button>
        <p className="h-5 text-xs text-muted-foreground" role="status">{copied ? 'کپی شد' : ''}</p>
        <p className="mt-1 leading-7">
          منتظر تایید مغازه است. برای تحویل در {persianDate(placed.delivery.date)} با شما تماس می‌گیریم.
        </p>
        {placed.walletUsed ? (
          <p className="mt-2 flex items-center gap-1 rounded-full bg-mint px-4 py-1 text-sm font-bold">
            <Wallet className="size-4" aria-hidden /> <Toman value={placed.walletUsed} /> از کیف پول شما پرداخت شد
          </p>
        ) : (
          <p className="mt-2 flex items-center gap-1 rounded-full bg-butter px-4 py-1 text-sm font-bold">
            <Store className="size-4" aria-hidden /> <Toman value={placed.remaining} /> را هنگام تحویل در مغازه پرداخت می‌کنید
          </p>
        )}
        {placed.pointsEarned > 0 ? (
          <p className="mt-2 flex items-center gap-1 rounded-full bg-butter px-4 py-1 text-sm font-bold">
            <Star className="size-4 fill-cocoa" aria-hidden /> {toFa(placed.pointsEarned)} امتیاز به حساب شما اضافه شد
          </p>
        ) : (
          <Link href="/login" className="mt-2 flex items-center gap-1 rounded-full bg-butter px-4 py-1 text-sm font-bold">
            <Star className="size-4 fill-cocoa" aria-hidden /> با ثبت‌نام، {toFa(WELCOME_POINTS)} امتیاز هدیه بگیرید
          </Link>
        )}
        <Link href={`/track?code=${encodeURIComponent(placed.code)}`} className="mt-6 rounded-full bg-cocoa px-6 py-3 font-bold text-cream">
          پیگیری سفارش
        </Link>
      </div>
    )
  }

  const inputCls = 'w-full rounded-2xl border-2 border-border bg-white px-4 py-3 outline-none transition-colors focus:border-cocoa'

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {belowMin && (
        <p role="alert" className="rounded-2xl bg-butter/60 p-3 text-sm font-medium">
          حداقل مبلغ خرید <Toman value={MIN_ORDER} /> است. جمع سفارش شما <Toman value={subtotal} /> است و برای ثبت سفارش باید <Toman value={MIN_ORDER - subtotal} /> دیگر اضافه کنید.
        </p>
      )}
      {!user && (
        <Link href="/login" className="flex items-center gap-2 rounded-2xl bg-mint/40 p-3 text-sm font-medium">
          <Star className="size-5 shrink-0 fill-cocoa" aria-hidden />
          <span>با ورود یا ثبت‌نام با موبایل، {toFa(WELCOME_POINTS)} امتیاز هدیه بگیرید و از امتیازها تخفیف بردارید.</span>
        </Link>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          نام و نام خانوادگی
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          شماره موبایل
          <input
            className={cn(inputCls, 'field-ltr')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            dir="ltr"
            readOnly={Boolean(user)}
            required
          />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-bold">روش تحویل</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[
            { id: 'pickup' as const, label: 'تحویل حضوری از مغازه', icon: Store, enabled: true },
            { id: 'delivery' as const, label: 'ارسال با پیک در اراک', icon: Truck, enabled: COURIER_ENABLED },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={!m.enabled}
              onClick={() => m.enabled && setMethod(m.id)}
              aria-pressed={method === m.id}
              className={cn(
                'flex items-center gap-2 rounded-2xl border-2 p-3 text-start text-sm font-medium transition-colors',
                method === m.id ? 'border-cocoa bg-butter/50' : 'border-border bg-white',
                !m.enabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <m.icon className="size-5 shrink-0" aria-hidden />
              <span className="flex flex-col">
                {m.label}
                {!m.enabled && <span className="text-[11px] font-normal text-muted-foreground">فعلاً غیرفعال</span>}
              </span>
            </button>
          ))}
        </div>
        {!COURIER_ENABLED && (
          <p className="mt-2 text-xs leading-6 text-muted-foreground">فعلاً ارسال با پیک غیرفعال است و فقط تحویل حضوری از مغازه انجام می‌شود.</p>
        )}
        {method === 'delivery' && COURIER_ENABLED && (
          <label className="mt-3 flex flex-col gap-1.5 text-sm font-bold">
            آدرس کامل
            <textarea className={cn(inputCls, 'min-h-20')} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />
            <span className="text-xs font-normal text-muted-foreground">هزینه پیک هنگام تسویه نهایی اعلام می‌شود.</span>
          </label>
        )}
      </fieldset>

      <DeliveryCalendar value={date} onChange={setDate} leadTime={leadTime} />

      <fieldset>
        <legend className="text-sm font-bold">روش پرداخت</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => walletEnough && setPayMethod('wallet')}
            aria-pressed={payMethod === 'wallet'}
            aria-disabled={!walletEnough}
            data-testid="pay-wallet"
            className={cn(
              'flex items-start gap-3 rounded-2xl border-2 p-3 text-start transition-colors',
              payMethod === 'wallet' ? 'border-cocoa bg-butter/50' : 'border-border bg-white',
              !walletEnough && 'cursor-not-allowed opacity-70',
            )}
          >
            <Wallet className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="min-w-0 text-sm">
              <span className="block font-bold">پرداخت با کیف پول</span>
              {!user ? (
                <span className="block text-xs leading-6 text-muted-foreground">
                  برای استفاده از کیف پول <Link href="/login" className="font-bold underline underline-offset-4">وارد حساب شوید</Link>
                </span>
              ) : !walletOwner ? (
                <span className="block text-xs leading-6 text-muted-foreground">شمارهٔ سفارش باید همان شمارهٔ حساب شما باشد</span>
              ) : walletBalance === null ? (
                <span className="block text-xs leading-6 text-muted-foreground">در حال دریافت موجودی…</span>
              ) : (
                <span className={cn('block text-xs leading-6', walletEnough ? 'text-muted-foreground' : 'font-bold text-destructive')}>
                  موجودی: <Toman value={walletBalance} />
                  {!walletEnough && (
                    <>
                      {' '}— برای این سفارش کافی نیست. <Link href="/wallet" className="underline underline-offset-4">کیف پول</Link>
                    </>
                  )}
                </span>
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPayMethod('in_store')}
            aria-pressed={payMethod === 'in_store'}
            data-testid="pay-in-store"
            className={cn('flex items-start gap-3 rounded-2xl border-2 p-3 text-start transition-colors', payMethod === 'in_store' ? 'border-cocoa bg-butter/50' : 'border-border bg-white')}
          >
            <Store className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="min-w-0 text-sm">
              <span className="block font-bold">پرداخت در مغازه</span>
              <span className="block text-xs leading-6 text-muted-foreground">
                {method === 'delivery' ? 'مبلغ هنگام تحویل پرداخت می‌شود؛ نحوهٔ دریافت برای ارسال با پیک هنگام تایید سفارش هماهنگ می‌شود.' : 'مبلغ را هنگام تحویل حضوری در مغازه پرداخت می‌کنید.'}
              </span>
            </span>
          </button>
        </div>
      </fieldset>

      {maxRedeemable > 0 && (
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-butter/40 p-3 text-sm">
          <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} className="size-5 accent-[var(--cocoa)]" />
          <span>
            استفاده از {toFa(maxRedeemable)} امتیاز شایسته و <Toman value={maxRedeemable * POINT_VALUE} /> تخفیف
          </span>
        </label>
      )}

      <div className="rounded-2xl border-2 border-dashed border-cocoa/25 p-3">
        {promo ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mint"><Ticket className="size-5" aria-hidden /></span>
            <p className="min-w-0 flex-1 leading-6">
              کد <strong dir="ltr" className="font-mono tracking-widest">{promo.code}</strong> اعمال شد
              <span className="block text-xs text-muted-foreground">{promo.label} · <Toman value={promo.discount} /> کسر شد</span>
            </p>
            <button type="button" onClick={() => { setPromo(null); setPromoMsg('') }} className="rounded-full p-2 hover:bg-muted" aria-label="حذف کد تخفیف"><X className="size-4" aria-hidden /></button>
          </div>
        ) : (
          <>
            <label htmlFor="promo-code" className="flex items-center gap-2 text-sm font-bold"><Ticket className="size-4" aria-hidden /> کد تخفیف دارید؟</label>
            <div className="mt-2 flex gap-2">
              <input
                id="promo-code"
                className={cn(inputCls, 'field-ltr flex-1 font-mono uppercase tracking-widest')}
                dir="ltr"
                value={promoInput}
                maxLength={24}
                autoComplete="off"
                autoCapitalize="characters"
                placeholder="YALDA1405"
                onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoMsg('') }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void checkPromo(promoInput) } }}
              />
              <button type="button" disabled={promoBusy || promoInput.trim().length < 3} onClick={() => void checkPromo(promoInput)} className="btn-3d flex shrink-0 items-center gap-1 rounded-xl bg-cocoa px-4 text-sm font-bold text-cream disabled:opacity-50">
                {promoBusy && <Loader2 className="size-4 animate-spin" aria-hidden />} اعمال
              </button>
            </div>
          </>
        )}
        {promoMsg && <p role="alert" className="mt-2 text-xs font-medium text-destructive"><MoneyText text={promoMsg} /></p>}
      </div>

      <dl className="space-y-2 rounded-2xl bg-muted p-4 text-sm">
        <div className="flex justify-between">
          <dt>جمع سفارش</dt>
          <dd><Toman value={subtotal} /></dd>
        </div>
        {promoDiscount > 0 && (
          <div className="flex justify-between text-destructive">
            <dt>کد تخفیف <span dir="ltr" className="font-mono">{promo?.code}</span></dt>
            <dd><Toman value={-promoDiscount} signed /></dd>
          </div>
        )}
        {discount > 0 && (
          <div className="flex justify-between text-destructive">
            <dt>تخفیف امتیاز</dt>
            <dd><Toman value={-discount} signed /></dd>
          </div>
        )}
        {kind === 'custom' && (
          <div className="flex justify-between border-t border-border pt-2 font-bold">
            <dt>مبلغ کل کیک</dt>
            <dd data-testid="deposit-total"><Toman value={total} /></dd>
          </div>
        )}
        <div className={cn('flex justify-between pt-2 text-base font-bold', kind === 'custom' ? '' : 'border-t border-border')}>
          <dt>{kind === 'custom' ? `بیعانه ${toFa(DEPOSIT_PERCENT)}٪ (پرداخت همین الان)` : 'مبلغ قابل پرداخت'}</dt>
          <dd data-testid="deposit-now"><Toman value={payNow} /></dd>
        </div>
        {walletUsed > 0 ? (
          <div className="flex justify-between text-destructive">
            <dt>کسر از کیف پول</dt>
            <dd><Toman value={-walletUsed} signed /></dd>
          </div>
        ) : (
          <div className="flex justify-between font-bold">
            <dt>پرداخت در مغازه (هنگام تحویل)</dt>
            <dd data-testid="pay-in-store-amount"><Toman value={payNow} /></dd>
          </div>
        )}
        {remaining > 0 && (
          <div className="flex justify-between text-muted-foreground">
            <dt>مانده ({toFa(100 - DEPOSIT_PERCENT)}٪ — پس از آماده شدن کیک)</dt>
            <dd data-testid="deposit-remaining"><Toman value={remaining} /></dd>
          </div>
        )}
        {kind === 'custom' && (
          <p className="text-xs leading-6 text-muted-foreground">
            هزینهٔ پیک و اضافه‌وزن احتمالی (در صورت وجود) هنگام تسویه نهایی به مانده اضافه می‌شود؛ مبلغ بیعانه تغییر نمی‌کند.
          </p>
        )}
      </dl>

      <div className="flex flex-col gap-2.5 rounded-2xl bg-muted/60 p-3 text-sm leading-6">
        {!alreadyAccepted && (
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--cocoa)]" aria-required="true" />
            <span>
              <Link href="/terms" target="_blank" className="font-bold underline underline-offset-4">قوانین و مقررات</Link> و{' '}
              <Link href="/privacy" target="_blank" className="font-bold underline underline-offset-4">حریم خصوصی</Link> سایت را خوانده‌ام و می‌پذیرم. <span className="text-destructive">*</span>
            </span>
          </label>
        )}
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--cocoa)]" />
          <span>اجازه می‌دهم شیرینی‌پزی شایسته، پیامک تخفیف‌ها و پیشنهادهای ویژه را برایم ارسال کند. <span className="text-muted-foreground">(اختیاری؛ هر زمان قابل لغو است)</span></span>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">
          <MoneyText text={error} />
        </p>
      )}

      <button
        type="submit"
        disabled={paying || belowMin || !walletOk}
        className="flex items-center justify-center gap-2 rounded-full bg-cocoa px-6 py-4 font-bold text-cream transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {paying ? <Loader2 className="size-5 animate-spin" aria-hidden /> : payMethod === 'wallet' ? <Lock className="size-5" aria-hidden /> : <Store className="size-5" aria-hidden />}
        {paying ? 'در حال ثبت سفارش…' : payMethod === 'wallet' ? <>ثبت سفارش و پرداخت <Toman value={payNow} /> از کیف پول</> : 'ثبت سفارش (پرداخت در مغازه)'}
      </button>
    </form>
  )
}
