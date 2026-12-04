'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownLeft, ArrowUpRight, Check, Copy, Gift, Loader2, LogIn, Share2, Wallet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { persianDate, toFa } from '@/lib/format'
import { REASON_LABEL } from '@/lib/wallet-labels'
import { cn } from '@/lib/utils'
import { Toman } from '@/components/ui/toman'

type Ledger = { id: number; delta: number; reason: string; note: string; balanceAfter: number; createdAt: string }
type Data = { balance: number; inviteCode: string; inviteBonus: number; invited: number; ledger: Ledger[] }

/** کیف پول مشتری: موجودی، کد دعوت (با لینک اشتراک‌گذاری) و تاریخچهٔ تراکنش‌ها؛ همه از سرور. */
export function WalletView() {
  const { user, hydrated, refreshWallet } = useStore()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    try {
      const get = () => fetch('/api/wallet', { cache: 'no-store' })
      let res = await get()
      if (res.status === 401) {
        await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ action: 'touch', phone: user.phone, name: user.name }) })
        res = await get()
      }
      if (!res.ok) throw new Error('bad')
      setData((await res.json()) as Data)
      setError('')
      void refreshWallet()
    } catch {
      setError('دریافت اطلاعات کیف پول انجام نشد؛ اتصال اینترنت را بررسی و دوباره تلاش کنید.')
    }
  }, [user, refreshWallet])

  useEffect(() => {
    void load()
  }, [load])

  if (!hydrated) return <div className="mx-auto h-72 max-w-3xl" />

  if (!user) {
    return (
      <section className="mx-auto max-w-xl rounded-[2rem] bg-white p-8 text-center soft-shadow">
        <Wallet className="mx-auto size-12" aria-hidden />
        <p className="mt-4 leading-8">برای دیدن کیف پول و کد دعوت خود، وارد حساب کاربری شوید.</p>
        <Link href="/login" className="btn-3d mt-5 inline-flex items-center gap-2 rounded-full bg-cocoa px-6 py-3 font-bold text-cream">
          <LogIn className="size-5" aria-hidden /> ورود / ثبت‌نام
        </Link>
      </section>
    )
  }

  const link = data && typeof window !== 'undefined' ? `${window.location.origin}/login?invite=${data.inviteCode}` : ''
  const shareText = data ? `با کد دعوت من (${data.inviteCode}) در شیرینی‌پزی شایسته ثبت‌نام کن و ${toFa(Math.round(data.inviteBonus / 1000))} هزار تومان هدیه بگیر:` : ''

  function copy(what: 'code' | 'link') {
    if (!data) return
    void navigator.clipboard?.writeText(what === 'code' ? data.inviteCode : link).then(() => {
      setCopied(what)
      setTimeout(() => setCopied(null), 1500)
    })
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4">
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

      <section className="rounded-[2rem] bg-gradient-to-br from-cocoa to-chocolate p-6 text-cream soft-shadow" aria-label="موجودی کیف پول">
        <p className="flex items-center gap-2 text-sm opacity-80"><Wallet className="size-4" aria-hidden /> موجودی قابل استفاده</p>
        <p className="mt-2 font-display text-5xl">{data ? <Toman value={data.balance} /> : <Loader2 className="size-8 animate-spin" aria-label="در حال دریافت" />}</p>
        <p className="mt-3 text-xs leading-6 opacity-80">
          در مرحلهٔ ثبت سفارش می‌توانید بخشی از مبلغ قابل‌پرداخت (یا همهٔ آن) را از کیف پول بدهید. اگر سفارشی رد شود، مبلغ پرداخت‌شده هم‌اینجا برمی‌گردد.
        </p>
      </section>

      {data && (
        <section className="rounded-[2rem] bg-white p-6 soft-shadow" aria-label="کد دعوت">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Gift className="size-6" aria-hidden /> دوستانتان را دعوت کنید</h2>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            هر دوستی که با کد شما ثبت‌نام کند، <Toman value={data.inviteBonus} /> هدیه در کیف پولش می‌گیرد.
            {data.invited > 0 && <> تا حالا {toFa(data.invited)} نفر با کد شما آمده‌اند.</>}
          </p>
          <button
            type="button"
            onClick={() => copy('code')}
            className="mt-4 flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-cocoa/40 bg-cream px-5 py-3 font-display text-3xl tracking-[0.3em]"
            dir="ltr"
            aria-label={`کپی کد دعوت ${data.inviteCode}`}
          >
            {data.inviteCode}
            {copied === 'code' ? <Check className="size-5" aria-hidden /> : <Copy className="size-5 text-muted-foreground" aria-hidden />}
          </button>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => copy('link')} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-muted py-3 text-sm font-bold">
              {copied === 'link' ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied === 'link' ? 'لینک کپی شد' : 'کپی لینک دعوت'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (navigator.share) void navigator.share({ text: shareText, url: link }).catch(() => undefined)
                else copy('link')
              }}
              className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-3 text-sm font-bold text-cream"
            >
              <Share2 className="size-4" aria-hidden /> اشتراک‌گذاری
            </button>
          </div>
          <p className="mt-3 text-xs leading-6 text-muted-foreground">هدیه فقط برای کاربر جدید (بدون سفارش قبلی) و یک‌بار برای هر شماره است.</p>
        </section>
      )}

      <section className="rounded-[2rem] bg-white p-6 soft-shadow" aria-label="تراکنش‌ها">
        <h2 className="font-display text-2xl">تراکنش‌ها</h2>
        {!data ? null : data.ledger.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">هنوز تراکنشی ندارید.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {data.ledger.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-3">
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', l.delta > 0 ? 'bg-mint' : 'bg-destructive/10 text-destructive')}>
                  {l.delta > 0 ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{REASON_LABEL[l.reason] ?? 'تراکنش'}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {persianDate(l.createdAt, { year: 'numeric', month: 'short', day: 'numeric' })}
                    {l.note ? ` · ${l.note}` : ''}
                  </p>
                </div>
                <div className="text-end text-sm font-bold">
                  <Toman value={l.delta} signed plus={l.delta > 0} />
                  <p className="text-[11px] font-normal text-muted-foreground">مانده: <Toman value={l.balanceAfter} /></p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
