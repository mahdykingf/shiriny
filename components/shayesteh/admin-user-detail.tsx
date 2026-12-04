'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, Wallet, X } from 'lucide-react'
import { persianDate, toFa } from '@/lib/format'
import { STATUS_COLOR, STATUS_LABEL } from '@/lib/status'
import { REASON_LABEL } from '@/lib/wallet-labels'
import { cn } from '@/lib/utils'
import { lockScroll } from '@/lib/scroll-lock'
import { Toman } from '@/components/ui/toman'
import type { OrderStatus } from '@/lib/types'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Flag = { id: string; text: string }
type OrderRow = {
  code: string
  createdAt: string
  status: OrderStatus
  kind: 'standard' | 'custom'
  total: number
  paidOnline: number
  walletUsed: number
  remaining: number
  refundedToWallet: number
  rejectReason: string
  flags: Flag[]
}
type LedgerRow = { id: number; delta: number; reason: string; note: string; balanceAfter: number; createdAt: string }
type Dossier = {
  customer: { phone: string; name: string; registered: boolean; createdAt: string; lastSeenAt: string; smsConsent: boolean; inviteCode: string | null; invitedBy: string | null }
  summary: { orders: number; byStatus: Record<string, number>; paid: number; refunded: number; net: number; walletSpent: number; flagged: number }
  wallet: { balance: number; ledgerSum: number; flags: Flag[] }
  orders: OrderRow[]
  ledger: LedgerRow[]
}

const day = (iso: string) => persianDate(iso, { year: '2-digit', month: 'numeric', day: 'numeric' })
const dayTime = (iso: string) => persianDate(iso, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const th = 'sticky top-0 whitespace-nowrap bg-muted px-2 py-1.5 text-start font-bold'
const td = 'whitespace-nowrap px-2 py-1.5'

function Card({ label, children, tone = 'bg-white' }: { label: string; children: React.ReactNode; tone?: string }) {
  return (
    <div className={cn('rounded-2xl p-3 ring-1 ring-black/5', tone)}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-extrabold">{children}</p>
    </div>
  )
}

/**
 * پروندهٔ مالی یک مشتری در یک پنجرهٔ جمع‌وجور: خلاصهٔ پرداخت‌ها، کیف پول، همهٔ سفارش‌ها (پرداخت‌شده/لغوشده/…) و تراکنش‌ها.
 * ردیف‌های دارای «ناهمخوانی» با رنگ و علامت ⚠ مشخص می‌شوند.
 */
export function UserDetail({ api, phone, onClose }: { api: Api; phone: string; onClose: () => void }) {
  const [data, setData] = useState<Dossier | null>(null)
  const [error, setError] = useState('')
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let alive = true
    api(`/api/admin/users/${encodeURIComponent(phone)}`)
      .then((d) => alive && setData(d as unknown as Dossier))
      .catch((e: Error) => {
        if (!alive || e.message === 'unauthorized') return
        const i = e.message.indexOf(': ')
        setError(e.message.startsWith('HTTP') && i > 0 ? e.message.slice(i + 2) : 'دریافت اطلاعات انجام نشد.')
      })
    return () => {
      alive = false
    }
  }, [api, phone])

  useEffect(() => {
    closeRef.current?.focus()
    const unlock = lockScroll()
    return unlock
  }, [])

  // onClose از والد به‌صورت تابع inline می‌آید؛ با ref، effect کلید Escape در هر رندر دوباره ساخته نمی‌شود
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const c = data?.customer
  const allFlags = data ? [...data.wallet.flags, ...data.orders.flatMap((o) => o.flags.map((f) => ({ ...f, text: `${o.code}: ${f.text}` })))] : []

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-cocoa/60 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="پروندهٔ مالی کاربر" className="relative w-full max-w-5xl rounded-3xl bg-cream p-4 soft-shadow sm:p-6">
        <button ref={closeRef} type="button" onClick={onClose} aria-label="بستن" className="absolute top-3 end-3 z-10 flex size-11 items-center justify-center rounded-full bg-white shadow">
          <X className="size-5" aria-hidden />
        </button>

        {error ? (
          <p role="alert" className="rounded-2xl bg-destructive/10 p-4 text-sm font-medium text-destructive">{error}</p>
        ) : !data || !c ? (
          <div className="flex justify-center py-16"><Loader2 className="size-7 animate-spin" aria-label="در حال دریافت" /></div>
        ) : (
          <>
            <div className="pe-12">
              <h2 className="font-display text-2xl">{c.name} {!c.registered && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal">مهمان</span>}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                <bdi dir="ltr">{c.phone}</bdi> • ثبت‌نام {day(c.createdAt)} • آخرین بازدید {day(c.lastSeenAt)} • پیامک {c.smsConsent ? 'موافق' : 'مخالف/نامشخص'}
                {c.inviteCode && <> • کد دعوت <bdi dir="ltr" className="font-mono">{c.inviteCode}</bdi></>}
                {c.invitedBy && <> • دعوت‌شده توسط <bdi dir="ltr">{c.invitedBy}</bdi></>}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Card label="موجودی کیف پول" tone="bg-mint/60"><Toman value={data.wallet.balance} /></Card>
              <Card label="جمع پرداخت‌شده"><Toman value={data.summary.paid} /></Card>
              <Card label="برگشت‌خورده به کیف پول"><Toman value={data.summary.refunded} /></Card>
              <Card label="پرداخت خالص"><Toman value={data.summary.net} /></Card>
              <Card label="پرداخت از کیف پول"><Toman value={data.summary.walletSpent} /></Card>
              <Card label="سفارش‌ها">
                {toFa(data.summary.orders)}
                <span className="ms-1 text-[11px] font-normal text-muted-foreground">
                  {(Object.keys(data.summary.byStatus) as OrderStatus[]).map((s) => `${STATUS_LABEL[s]} ${toFa(data.summary.byStatus[s])}`).join(' · ')}
                </span>
              </Card>
            </div>

            {allFlags.length > 0 && (
              <div role="alert" className="mt-3 rounded-2xl bg-butter/60 p-3 text-xs leading-6">
                <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="size-4" aria-hidden /> {toFa(allFlags.length)} مورد نیازمند بررسی</p>
                <ul className="mt-1 list-disc ps-5">
                  {allFlags.map((f, i) => <li key={i}>{f.text}</li>)}
                </ul>
              </div>
            )}

            <h3 className="mt-5 text-sm font-bold">سفارش‌ها و پرداخت‌ها</h3>
            <div className="mt-2 max-h-80 overflow-auto rounded-2xl bg-white ring-1 ring-black/5">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr>
                    <th className={th}>کد</th><th className={th}>تاریخ</th><th className={th}>وضعیت</th><th className={th}>مبلغ سفارش</th>
                    <th className={th}>پرداخت‌شده</th><th className={th}>از کیف پول</th><th className={th}>مانده</th><th className={th}>برگشتی به کیف پول</th><th className={th}>توضیح / هشدار</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((o) => (
                    <tr key={o.code} className={cn('border-t border-border', o.flags.length > 0 ? 'bg-butter/40' : o.status === 'rejected' ? 'bg-destructive/5' : '')}>
                      <td className={cn(td, 'font-mono font-bold')} dir="ltr">{o.code}</td>
                      <td className={td}>{dayTime(o.createdAt)}</td>
                      <td className={td}><span className={cn('rounded-full px-2 py-0.5 font-bold', STATUS_COLOR[o.status])}>{STATUS_LABEL[o.status]}</span></td>
                      <td className={td}><Toman value={o.total} /></td>
                      <td className={td}><Toman value={o.paidOnline} /></td>
                      <td className={td}>{o.walletUsed > 0 ? <Toman value={o.walletUsed} /> : '—'}</td>
                      <td className={td}>{o.remaining > 0 ? <Toman value={o.remaining} /> : '—'}</td>
                      <td className={td}>{o.refundedToWallet > 0 ? <Toman value={o.refundedToWallet} /> : '—'}</td>
                      <td className="min-w-48 px-2 py-1.5">
                        {o.rejectReason && <span className="block text-muted-foreground">دلیل رد: {o.rejectReason}</span>}
                        {o.flags.map((f) => <span key={f.id} className="flex items-start gap-1 font-bold text-[#8a5a00]"><AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />{f.text}</span>)}
                      </td>
                    </tr>
                  ))}
                  {data.orders.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">این کاربر سفارشی ندارد.</td></tr>}
                </tbody>
              </table>
            </div>

            <h3 className="mt-5 flex items-center gap-1.5 text-sm font-bold"><Wallet className="size-4" aria-hidden /> تراکنش‌های کیف پول</h3>
            <div className="mt-2 max-h-64 overflow-auto rounded-2xl bg-white ring-1 ring-black/5">
              <table className="w-full min-w-[560px] text-xs">
                <thead><tr><th className={th}>تاریخ</th><th className={th}>نوع</th><th className={th}>مبلغ</th><th className={th}>مانده</th><th className={th}>توضیح</th></tr></thead>
                <tbody>
                  {data.ledger.map((l) => (
                    <tr key={l.id} className="border-t border-border">
                      <td className={td}>{dayTime(l.createdAt)}</td>
                      <td className={td}>{REASON_LABEL[l.reason] ?? l.reason}</td>
                      <td className={cn(td, 'font-bold', l.delta < 0 && 'text-destructive')}><Toman value={l.delta} signed plus={l.delta > 0} /></td>
                      <td className={td}><Toman value={l.balanceAfter} /></td>
                      <td className="px-2 py-1.5 text-muted-foreground">{l.note}</td>
                    </tr>
                  ))}
                  {data.ledger.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">تراکنشی ثبت نشده است.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-6 text-muted-foreground">باز کردن این پرونده در گزارش فعالیت‌ها (برای نظارت مالک) ثبت می‌شود. حداکثر ۲۰۰ سفارش آخر و ۱۰۰ تراکنش آخر نمایش داده می‌شود.</p>
          </>
        )}
      </div>
    </div>
  )
}
