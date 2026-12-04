'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { Award, LogIn, LogOut, PackageSearch, Pencil, ShoppingBag, Sparkles, Star, Wallet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { maskPhone } from '@/lib/lucky'
import { toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ALL_BADGES } from '@/lib/badges'
import { useMe } from '@/lib/use-me'
import { Logo } from './logo'
import { UserAvatar } from './avatar'
import { AvatarPicker } from './avatar-picker'
import { Toman } from '@/components/ui/toman'

/**
 * هدر فقط شامل موارد مهم است:
 * راست (RTL): لوگو + «گردونه شانس و قرعه‌کشی زنده»
 * چپ: کیف پول، ستاره‌ها (امتیاز)، پروفایل، سبد خرید
 * پیگیری سفارش (و کد تحویل) داخل پروفایل است؛ بالای سایت چیز اضافه‌ای نمی‌ماند.
 * موبایل: ردیف اول لوگو + کیف پول/ستاره/پروفایل/سبد؛ ردیف دوم فقط گردونه و قرعه‌کشی.
 */
export function SiteHeader() {
  const { cart, points, walletBalance, user, logoutUser, setCartOpen, hydrated } = useStore()
  const [profileOpen, setProfileOpen] = useState(false)
  const [editAvatar, setEditAvatar] = useState(false)
  const { me, reload: reloadMe, setAvatar } = useMe(user?.phone ?? null)
  const pathname = usePathname()
  const profileRef = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)
  const profilePanelId = useId()
  const count = cart.reduce((n, l) => n + l.qty, 0)
  const wallet = walletBalance ?? 0
  const walletReady = hydrated && walletBalance !== null

  // بستن پاپ‌اور با کلیک بیرون / Escape (و بازگرداندن فوکوس)
  useEffect(() => {
    if (!profileOpen) return
    // pointerdown (نه mousedown): روی iOS لمس روی عنصرِ غیرتعاملی رویداد ماوس تولید نمی‌کند و پاپ‌اور بسته نمی‌شد
    const onDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setProfileOpen(false)
      profileButtonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [profileOpen])

  // با باز شدن پروفایل، اطلاعات تازه (خرید کل، نشان‌ها، کیف پول) از سرور خوانده می‌شود
  useEffect(() => {
    if (profileOpen) void reloadMe()
    else setEditAvatar(false)
  }, [profileOpen, reloadMe])

  if (pathname.startsWith('/admin')) return null

  const onLottery = pathname.startsWith('/lottery')

  const lotteryChip = (
    <Link
      href="/lottery"
      aria-current={onLottery ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-full bg-cocoa px-3 py-2 text-sm font-bold text-cream transition-transform hover:-translate-y-0.5',
        onLottery && 'ring-2 ring-caramel ring-offset-2 ring-offset-cream',
      )}
    >
      <span className="relative flex size-2.5" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
      </span>
      <Sparkles className="size-4" aria-hidden />
      <span>گردونه شانس و قرعه‌کشی زنده</span>
    </Link>
  )

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-3 md:px-6 md:pt-4">
      <div className="glass soft-shadow mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-full border border-white/60 px-2 py-1.5 sm:px-3 sm:py-2 md:px-5">
        {/* راست: لوگو + گردونه و قرعه‌کشی (فقط دسکتاپ) */}
        <div className="flex min-w-0 items-center gap-3">
          <Logo />
          <div className="hidden md:block">{lotteryChip}</div>
        </div>

        {/* چپ→راست (فیزیکی): پروفایل ← سبد خرید ← ستاره‌ها ← کیف پول؛ برای مهمان به‌جای پروفایل دکمهٔ «ورود» */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 md:gap-2">
          {user && (
            <>
              <Link
                href="/wallet"
                className="flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-mint px-2.5 py-2 text-sm font-bold transition-transform hover:-translate-y-0.5 sm:px-3"
                aria-label={walletReady ? `کیف پول: ${toFa(wallet)} تومان اعتبار` : 'کیف پول'}
              >
                <Wallet className="size-4" aria-hidden />
                <span aria-hidden className="hidden text-xs sm:inline sm:text-sm">
                  {walletReady ? <Toman value={wallet} className="max-sm:[&_bdi]:text-xs" /> : '—'}
                </span>
              </Link>
              <Link
                href="/track"
                className="flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-butter px-2.5 py-2 text-sm font-bold transition-transform hover:-translate-y-0.5 sm:px-3"
                aria-label={hydrated ? `${toFa(points)} ستاره (امتیاز شایسته)` : 'ستاره‌ها'}
              >
                <Star className="size-4 fill-cocoa" aria-hidden />
                <span aria-hidden>{hydrated ? toFa(points) : '—'}</span>
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-cocoa px-2.5 text-sm font-bold text-cream transition-transform hover:-translate-y-0.5 sm:px-3.5"
            aria-haspopup="dialog"
            aria-label={`سبد خرید، ${toFa(count)} کالا`}
          >
            <ShoppingBag className="size-4 sm:size-5" aria-hidden />
            <span aria-hidden="true" className="hidden whitespace-nowrap text-sm sm:inline">سبد خرید</span>
            {count > 0 && (
              <span aria-hidden="true" className="flex min-w-5 items-center justify-center rounded-full bg-candy px-1 text-[11px] font-bold leading-5 text-cocoa max-sm:absolute max-sm:-end-1 max-sm:-top-1 max-sm:shadow">
                {toFa(count)}
              </span>
            )}
          </button>

          {user ? (
            <div ref={profileRef} className="relative">
              <button
                ref={profileButtonRef}
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-expanded={profileOpen}
                aria-haspopup="dialog"
                aria-controls={profileOpen ? profilePanelId : undefined}
                aria-label={`پروفایل ${user.name}`}
                className="relative flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-white/80 pe-1 ps-1 transition-transform hover:-translate-y-0.5 sm:pe-3"
              >
                <UserAvatar name={user.name} avatar={me?.avatar ?? null} size={32} />
                <span className="hidden max-w-24 truncate text-sm font-bold sm:inline">{user.name.split(' ')[0]}</span>
                <span aria-hidden className="absolute -bottom-0.5 -start-0.5 size-3 rounded-full border-2 border-white bg-green-500" />
              </button>
              {profileOpen && (
                <div
                  id={profilePanelId}
                  role="dialog"
                  aria-label="پروفایل"
                  className="soft-shadow fixed inset-x-3 top-[calc(env(safe-area-inset-top)+6.25rem)] z-50 max-h-[calc(100dvh-env(safe-area-inset-top)-7rem)] md:top-[5.25rem] overflow-y-auto overscroll-contain rounded-3xl border border-border bg-white p-4 md:absolute md:inset-x-auto md:top-full md:start-0 md:mt-3 md:w-80"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <UserAvatar name={user.name} avatar={me?.avatar ?? null} size={56} />
                      <button
                        type="button"
                        onClick={() => setEditAvatar((v) => !v)}
                        aria-expanded={editAvatar}
                        aria-label="تغییر عکس پروفایل"
                        className="absolute -bottom-1.5 -end-1.5 flex size-8 items-center justify-center rounded-full bg-cocoa text-cream ring-2 ring-white"
                      >
                        <Pencil className="size-3.5" aria-hidden />
                      </button>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-xl">{user.name}</p>
                      <p className="money text-xs text-muted-foreground" dir="ltr">{maskPhone(user.phone)}</p>
                      {me?.city && <p className="text-xs text-muted-foreground">{me.city}</p>}
                    </div>
                  </div>
                  {editAvatar && (
                    <div className="mt-3 rounded-2xl bg-cream p-3">
                      <AvatarPicker avatar={me?.avatar ?? null} onChange={(a) => { setAvatar(a); void reloadMe() }} />
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm font-bold">
                    <div className="rounded-2xl bg-mint/60 p-2">
                      <Wallet className="mx-auto mb-1 size-4" aria-hidden />
                      <p className="text-[11px] font-medium text-muted-foreground">موجودی کیف پول</p>
                      {walletReady ? <Toman value={wallet} className="text-xs" /> : '—'}
                    </div>
                    <div className="rounded-2xl bg-butter/70 p-2">
                      <Star className="mx-auto mb-1 size-4 fill-cocoa" aria-hidden />
                      <p className="text-[11px] font-medium text-muted-foreground">امتیاز</p>
                      {toFa(points)} ستاره
                    </div>
                    <div className="col-span-2 rounded-2xl bg-peach/50 p-2" data-testid="total-purchases">
                      <p className="text-[11px] font-medium text-muted-foreground">میزان خرید کل{me ? ` (${toFa(me.stats.orders)} سفارش)` : ''}</p>
                      {me ? <Toman value={me.stats.spent} className="text-sm" /> : '—'}
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold"><Award className="size-4" aria-hidden /> نشان‌ها</p>
                    <ul className="flex flex-wrap gap-1.5" aria-label="نشان‌های کسب‌شده">
                      {ALL_BADGES.map((b) => {
                        const earned = me?.badges.some((x) => x.id === b.id) ?? false
                        return (
                          <li key={b.id} title={b.hint} className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold', earned ? 'bg-cocoa text-cream' : 'bg-muted text-muted-foreground opacity-70')}>
                            {b.label}
                            {/* روی لمس tooltip (title) وجود ندارد؛ راهنما برای نشان‌های کسب‌نشده زیر خود نشان دیده می‌شود */}
                            {!earned && <span className="block text-[10px] font-normal leading-4">{b.hint}</span>}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                  <Link href="/wallet" onClick={() => setProfileOpen(false)} className="mt-3 flex items-center gap-2 rounded-2xl bg-mint/50 px-4 py-2.5 text-sm font-bold hover:bg-mint">
                    <Wallet className="size-4" aria-hidden /> کیف پول و کد دعوت
                  </Link>
                  <Link href="/track" onClick={() => setProfileOpen(false)} className="mt-2 flex items-center gap-2 rounded-2xl bg-cream px-4 py-2.5 text-sm font-bold hover:bg-peach/50">
                    <PackageSearch className="size-4" aria-hidden /> پیگیری سفارش و کد تحویل
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      void fetch('/api/me/logout', { method: 'POST' }).catch(() => undefined)
                      logoutUser()
                      setProfileOpen(false)
                    }}
                    className="mt-2 flex w-full items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="size-4" aria-hidden /> خروج از حساب
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="flex items-center gap-1.5 rounded-full bg-butter px-3 py-2 text-sm font-bold transition-transform hover:-translate-y-0.5">
              <LogIn className="size-4" aria-hidden />
              <span>ورود</span>
            </Link>
          )}
        </div>
      </div>

      {/* موبایل: ردیف دوم فقط گردونه و قرعه‌کشی */}
      <div className="mx-auto mt-2 flex max-w-6xl items-center justify-center md:hidden">
        <div className="[&_a]:min-h-9 [&_a]:py-1.5 [&_a]:text-xs [&_a]:shadow-md">{lotteryChip}</div>
      </div>
    </header>
  )
}
