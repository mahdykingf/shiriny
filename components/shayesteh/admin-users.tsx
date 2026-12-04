'use client'

import { CakeLoader } from './cake-loader'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download, MessageSquareText, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { persianDate, toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Toman } from '@/components/ui/toman'
import { UserDetail } from './admin-user-detail'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>

type UserRow = {
  phone: string
  name: string
  registered: boolean
  termsAcceptedAt: string | null
  smsConsent: boolean
  smsConsentAt: string | null
  source: string
  createdAt: string
  lastSeenAt: string
  orders: number
  spent: number
}
type Stats = { registered: number; sms: number; total: number; week: number }
type Filter = 'registered' | 'sms' | 'all'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'registered', label: 'ثبت‌نام‌شده‌ها' },
  { id: 'sms', label: 'موافق پیامک' },
  { id: 'all', label: 'همهٔ مشتریان (با مهمان‌ها)' },
]
const day = (iso: string) => persianDate(iso, { year: 'numeric', month: 'short', day: 'numeric' })

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Users; label: string; value: number; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-white p-4 soft-shadow">
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', tone)}><Icon className="size-5" aria-hidden /></span>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-2xl">{toFa(value)}</p>
      </div>
    </div>
  )
}

export function AdminUsers({ api, canFinance = false }: { api: Api; canFinance?: boolean }) {
  // با دسترسی «جزئیات مالی کاربر»، کلیک روی نام یا شماره پروندهٔ مالی او را باز می‌کند
  const [detail, setDetail] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('registered')
  const [q, setQ] = useState('')
  const [users, setUsers] = useState<UserRow[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const seq = useRef(0)

  const load = useCallback(
    async (append: boolean, before?: string) => {
      const mine = ++seq.current
      setLoading(true)
      try {
        const qs = new URLSearchParams({ filter, q })
        if (append && before) qs.set('before', before)
        const data = (await api(`/api/admin/users?${qs}`)) as { users: UserRow[]; hasMore: boolean; stats: Stats }
        if (mine !== seq.current) return
        setUsers((cur) => (append ? [...cur, ...data.users] : data.users))
        setHasMore(data.hasMore)
        setStats(data.stats)
        setError('')
      } catch (e) {
        if (mine === seq.current && (e as Error).message !== 'unauthorized') setError('دریافت فهرست کاربران انجام نشد.')
      } finally {
        if (mine === seq.current) setLoading(false)
      }
    },
    [api, filter, q],
  )

  // جست‌وجو با تأخیر کوتاه
  useEffect(() => {
    const t = setTimeout(() => void load(false), q ? 350 : 0)
    return () => clearTimeout(t)
  }, [load, q])

  async function remove(u: UserRow) {
    if (!window.confirm(`اطلاعات «${u.name}» (${u.phone}) حذف شود؟ سفارش‌های او برای حسابداری می‌ماند. این کار قابل بازگشت نیست.`)) return
    try {
      await api('/api/admin/users', { method: 'DELETE', body: JSON.stringify({ phone: u.phone }) })
      setUsers((cur) => cur.filter((x) => x.phone !== u.phone))
    } catch {
      setError('حذف انجام نشد.')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={Users} label="کاربران ثبت‌نام‌شده" value={stats?.registered ?? 0} tone="bg-butter" />
        <Stat icon={UserPlus} label="ثبت‌نام ۷ روز اخیر" value={stats?.week ?? 0} tone="bg-mint" />
        <Stat icon={MessageSquareText} label="موافق دریافت پیامک" value={stats?.sms ?? 0} tone="bg-candy/60" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-white p-3 soft-shadow">
        <div role="group" aria-label="فیلتر" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={cn('rounded-full px-3 py-1.5 text-xs font-bold', filter === f.id ? 'bg-cocoa text-cream' : 'bg-muted')}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative ms-auto block min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی نام یا شماره" aria-label="جست‌وجوی کاربر" className="w-full rounded-full border-2 border-border bg-white py-2 ps-9 pe-3 text-sm outline-none focus:border-cocoa" />
        </label>
        <a href={`/api/admin/users?format=csv&filter=${filter}`} className="flex items-center gap-1.5 rounded-full bg-butter px-4 py-2 text-xs font-bold" download>
          <Download className="size-4" aria-hidden /> خروجی CSV
        </a>
      </div>

      {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-3xl bg-white soft-shadow">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-muted text-start">
            <tr>
              <th className="p-3 text-start">نام</th>
              <th className="p-3 text-start">موبایل</th>
              <th className="p-3 text-start">تاریخ ثبت‌نام</th>
              <th className="p-3 text-start">قوانین</th>
              <th className="p-3 text-start">پیامک</th>
              <th className="p-3 text-start">سفارش</th>
              <th className="p-3 text-start">جمع خرید</th>
              <th className="p-3"><span className="sr-only">حذف</span></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.phone} className="border-t border-border align-middle">
                <td className="p-3 font-bold">
                  {canFinance ? (
                    <button type="button" onClick={() => setDetail(u.phone)} className="text-start underline decoration-dotted underline-offset-4 hover:text-caramel" aria-label={`پروندهٔ مالی ${u.name}`}>{u.name}</button>
                  ) : u.name}
                  {!u.registered && <span className="ms-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-normal">مهمان</span>}
                </td>
                <td className="p-3" dir="ltr">
                  {canFinance ? <button type="button" onClick={() => setDetail(u.phone)} className="underline decoration-dotted underline-offset-4 hover:text-caramel">{u.phone}</button> : u.phone}
                </td>
                <td className="p-3 text-xs text-muted-foreground">{day(u.createdAt)}</td>
                <td className="p-3 text-xs">
                  {u.termsAcceptedAt ? <span className="flex items-center gap-1 text-[#1f7a5f]"><Check className="size-3.5" aria-hidden /> {day(u.termsAcceptedAt)}</span> : <span className="text-muted-foreground" title="حساب قدیمی بدون ثبت پذیرش">—</span>}
                </td>
                <td className="p-3 text-xs">
                  {u.smsConsent ? <span className="rounded-full bg-mint px-2 py-0.5 font-bold">موافق</span> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="p-3">{toFa(u.orders)}</td>
                <td className="p-3">{u.spent > 0 ? <Toman value={u.spent} /> : <span className="text-muted-foreground">—</span>}</td>
                <td className="p-3">
                  <button type="button" onClick={() => void remove(u)} className="rounded-full p-2 text-destructive hover:bg-destructive/10" aria-label={`حذف ${u.name}`}>
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
            {!loading && users.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">کاربری یافت نشد.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-center">
        {loading ? (
          <CakeLoader size="sm" label="در حال بارگذاری…" />
        ) : (
          hasMore && (
            <button type="button" onClick={() => void load(true, users.at(-1)?.createdAt)} className="rounded-full border-2 border-cocoa px-6 py-2.5 text-sm font-bold">
              نمایش بیشتر
            </button>
          )
        )}
      </div>
      {detail && <UserDetail api={api} phone={detail} onClose={() => setDetail(null)} />}
      <p className="text-xs leading-6 text-muted-foreground">
        فهرست «موافق پیامک» فقط شامل کسانی است که خودشان تیک اجازهٔ پیامک را زده‌اند؛ برای ارسال تبلیغاتی فقط از همین فهرست استفاده کنید. ثبت‌نام کاربران هنوز با تأیید پیامکی واقعی انجام نمی‌شود.
      </p>
    </div>
  )
}
