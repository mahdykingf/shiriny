'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Boxes, Loader2, RefreshCw, ShoppingBag, TrendingUp, Users } from 'lucide-react'
import { ANALYTICS_RANGES, type AnalyticsPayload, type AnalyticsRange, type SeriesPoint } from '@/lib/analytics-types'
import { deliveryIso } from '@/lib/delivery'
import { moneyParts, persianDate } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

/* ───────── پالت برند (کرمی/شکلاتی) — هماهنگ با پنل مدیریت ───────── */
const C = { cocoa: '#3a2115', caramel: '#b4712f', pink: '#e8457f', mint: '#1fa588', butter: '#e5a712', violet: '#7c5cd6', blue: '#3b7ddd', red: '#d6455d', grid: '#eadccb', mute: '#8a7360', track: '#f1e6d6' } as const
const STATUS_COLOR: Record<OrderStatus, string> = { pending: C.butter, baking: C.blue, ready: C.mint, shipped: C.violet, rejected: C.red }
const STATUS_SHORT: Record<OrderStatus, string> = { pending: 'منتظر تایید', baking: 'در حال پخت', ready: 'آماده تحویل', shipped: 'ارسال / تحویل شد', rejected: 'رد شده' }
const FUNNEL_LABEL = { visit: 'بازدید (نشست)', engaged: 'مشاهدهٔ محصول یا استودیو', checkout: 'ورود به تسویه', order: 'ثبت سفارش' } as const
const WEEKDAYS = [
  { name: 'شنبه', dow: 6 },
  { name: 'یکشنبه', dow: 0 },
  { name: 'دوشنبه', dow: 1 },
  { name: 'سه‌شنبه', dow: 2 },
  { name: 'چهارشنبه', dow: 3 },
  { name: 'پنجشنبه', dow: 4 },
  { name: 'جمعه', dow: 5 },
] as const

const TABS = [
  { id: 'overview', label: 'نمای کلی', icon: TrendingUp },
  { id: 'orders', label: 'سفارش‌ها', icon: ShoppingBag },
  { id: 'users', label: 'کاربران و قیف', icon: Users },
  { id: 'products', label: 'محصولات و الگو', icon: Boxes },
] as const
type TabId = (typeof TABS)[number]['id']

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const pct = (r: number) => `${(Math.max(0, r) * 100).toFixed(1)}%`
const dayLabel = (ymd: string) => persianDate(deliveryIso(ymd), { day: 'numeric', month: 'short', timeZone: 'UTC' })

/* ───────── اجزای پایه ───────── */
function Card({ title, hint, children, className, action }: { title: string; hint?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn('rounded-3xl bg-white p-5 soft-shadow', className)}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl text-cocoa">{title}</h2>
          {hint && <p className="mt-0.5 text-[11px] text-[#8a7360]">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

/** مبلغ تومانی با JetBrains Mono (ارقام هم‌عرض) */
function Money({ value, signed, className, unit = true }: { value: number; signed?: boolean; className?: string; unit?: boolean }) {
  const { negative, digits } = moneyParts(value, { signed })
  return (
    <span className="whitespace-nowrap">
      <bdi dir="ltr" className={cn('money font-mono tabular-nums', className)}>
        {negative ? '\u2212' : ''}
        {digits}
      </bdi>
      {unit && <span className="ms-1 text-[11px] font-normal text-[#8a7360]">تومان</span>}
    </span>
  )
}

const Num = ({ v, className }: { v: number | string; className?: string }) => (
  <bdi dir="ltr" className={cn('font-mono tabular-nums', className)}>
    {typeof v === 'number' ? int.format(v) : v}
  </bdi>
)

function Spark({ values, color, className }: { values: number[]; color: string; className?: string }) {
  const max = Math.max(1, ...values)
  const pts = values.map((v, i) => `${values.length === 1 ? 50 : (i / (values.length - 1)) * 100},${28 - (v / max) * 26}`).join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn('h-9 w-full', className)} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Kpi({ label, icon: Icon, color, children, sub, spark }: { label: string; icon: typeof TrendingUp; color: string; children: React.ReactNode; sub?: React.ReactNode; spark?: number[] }) {
  return (
    <div className="flex flex-col rounded-3xl bg-white p-4 soft-shadow">
      <div className="flex items-center gap-2 text-xs font-bold text-[#8a7360]">
        <span className="flex size-8 items-center justify-center rounded-xl" style={{ background: `${color}1f`, color }}>
          <Icon className="size-4" aria-hidden />
        </span>
        {label}
      </div>
      <p className="mt-3 text-2xl font-bold text-cocoa">{children}</p>
      {sub && <p className="mt-1 text-[11px] leading-5 text-[#8a7360]">{sub}</p>}
      {spark && spark.length > 1 && <Spark values={spark} color={color} className="mt-2" />}
    </div>
  )
}

function Bar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full" style={{ background: C.track }} aria-hidden>
      <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, ratio * 100))}%`, background: color }} />
    </div>
  )
}

/* ───────── نمودار درآمد (SVG سبک) ───────── */
function RevenueChart({ points, kind, accent }: { points: SeriesPoint[]; kind: 'daily' | 'weekly' | 'monthly'; accent: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 720
  const H = 250
  const pad = { l: 52, r: 12, t: 14, b: 26 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const max = Math.max(1, ...points.map((p) => p.revenue))
  const mag = 10 ** Math.floor(Math.log10(max))
  const top = Math.ceil(max / mag / 2) * mag * 2 || 1
  const x = (i: number) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw)
  const bw = Math.max(6, (iw / points.length) * 0.62)
  const bx = (i: number) => pad.l + ((i + 0.5) / points.length) * iw
  const y = (v: number) => pad.t + ih - (v / top) * ih
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.revenue).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${pad.t + ih} L${x(0).toFixed(1)},${pad.t + ih} Z`
  const label = (p: SeriesPoint) => (kind === 'monthly' ? p.label : dayLabel(p.label))
  const every = Math.max(1, Math.ceil(points.length / 7))
  const gid = `g-${kind}`
  const hp = hover === null ? null : points[hover]
  const hx = hover === null ? 0 : kind === 'daily' ? x(hover) : bx(hover)

  return (
    <div className="relative" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="نمودار درآمد به تومان">
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeDasharray={t === 0 ? undefined : '3 5'} />
            <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill={C.mute} className="font-mono">
              {compact.format(t)}
            </text>
          </g>
        ))}
        {kind === 'daily' ? (
          <>
            <path d={area} fill={`url(#${gid})`} />
            <path d={line} fill="none" stroke={accent} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : (
          points.map((p, i) => <rect key={p.key} x={bx(i) - bw / 2} y={y(p.revenue)} width={bw} height={Math.max(0, pad.t + ih - y(p.revenue))} rx="5" fill={accent} opacity={hover === i ? 1 : 0.75} />)
        )}
        {points.map((p, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <text key={p.key} x={kind === 'daily' ? x(i) : bx(i)} y={H - 7} textAnchor="middle" fontSize="10" fill={C.mute}>
              {label(p)}
            </text>
          ) : null,
        )}
        {hover !== null && kind === 'daily' && <circle cx={x(hover)} cy={y(points[hover].revenue)} r="5" fill="#fff" stroke={accent} strokeWidth="2.5" />}
        {points.map((p, i) => (
          <rect key={`h${p.key}`} x={(kind === 'daily' ? x(i) : bx(i)) - iw / points.length / 2} y={pad.t} width={iw / points.length} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)} />
        ))}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-xl bg-cocoa px-3 py-2 text-xs text-cream shadow-xl" style={{ left: `${Math.min(88, Math.max(12, (hx / W) * 100))}%` }} dir="rtl">
          <p className="opacity-70">{label(hp)}</p>
          <p className="mt-0.5 font-bold"><Money value={hp.revenue} /></p>
          <p className="opacity-70"><Num v={hp.orders} /> سفارش</p>
        </div>
      )}
    </div>
  )
}

function Donut({ data }: { data: { status: OrderStatus; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0)
  const R = 52
  const Cc = 2 * Math.PI * R
  let acc = 0
  return (
    <svg viewBox="0 0 140 140" className="size-36 shrink-0 -rotate-90" role="img" aria-label="سهم وضعیت سفارش‌ها">
      <circle cx="70" cy="70" r={R} fill="none" stroke={C.track} strokeWidth="16" />
      {total > 0 &&
        data.map((d) => {
          const len = (d.count / total) * Cc
          const el = <circle key={d.status} cx="70" cy="70" r={R} fill="none" stroke={STATUS_COLOR[d.status]} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 2)} ${Cc}`} strokeDashoffset={-acc} />
          acc += len
          return el
        })}
      <text x="70" y="70" textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="700" fill={C.cocoa} className="rotate-90 font-mono" style={{ transformOrigin: '70px 70px' }}>
        {int.format(total)}
      </text>
    </svg>
  )
}

function Mini({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="rounded-2xl p-3" style={{ background: `${color}14` }}>
      <p className="text-[11px] text-[#8a7360]">{label}</p>
      <p className="mt-1 text-xl font-bold" style={{ color }}>{value}</p>
    </div>
  )
}

/* ───────── داشبورد ───────── */
export function AnalyticsDashboard() {
  const router = useRouter()
  const [days, setDays] = useState<AnalyticsRange>(30)
  const [tab, setTab] = useState<TabId>('overview')
  const [series, setSeries] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const [data, setData] = useState<AnalyticsPayload | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const mine = ++seq.current
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/analytics?days=${days}`, { cache: 'no-store' })
      if (res.status === 401) return router.replace('/admin/login')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = (await res.json()) as AnalyticsPayload
      if (mine === seq.current) {
        setData(json)
        setError('')
      }
    } catch {
      if (mine === seq.current) setError('دریافت آمار انجام نشد. اتصال را بررسی و دوباره تلاش کنید.')
    } finally {
      if (mine === seq.current) setLoading(false)
    }
  }, [days, router])

  useEffect(() => {
    void load()
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 30_000)
    return () => clearInterval(t)
  }, [load])

  const maxHour = useMemo(() => Math.max(1, ...(data?.trends.hour ?? [1])), [data])
  const maxDow = useMemo(() => Math.max(1, ...(data?.trends.weekday ?? [1])), [data])
  const dailySpark = useMemo(() => (data?.revenue.daily ?? []).slice(-14).map((p) => p.revenue), [data])

  return (
    <main className="min-h-app bg-cream text-cocoa">
      <header className="sticky top-0 z-20 border-b border-border bg-white/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="flex size-9 items-center justify-center rounded-full bg-muted hover:bg-butter" aria-label="بازگشت به پنل مدیریت">
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <div>
              <h1 className="font-display text-2xl leading-none">داشبورد تحلیلی</h1>
              {data && (
                <p className="mt-1 text-[11px] text-[#8a7360]">
                  به‌روزرسانی <Num v={new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }).format(new Date(data.generatedAt))} /> • وقت تهران
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="بازهٔ زمانی" className="flex rounded-full bg-muted p-1">
              {ANALYTICS_RANGES.map((r) => (
                <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)} className={cn('rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors', days === r ? 'bg-cocoa text-cream' : 'text-[#8a7360] hover:text-cocoa')}>
                  {r} روز
                </button>
              ))}
            </div>
            <button type="button" onClick={() => void load()} className="flex size-9 items-center justify-center rounded-full bg-muted hover:bg-butter" aria-label="تازه‌سازی">
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6" role="tablist" aria-label="بخش‌های داشبورد">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn('flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold', tab === t.id ? 'bg-butter' : 'text-[#8a7360] hover:bg-muted')}>
              <t.icon className="size-4" aria-hidden /> {t.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && <p role="alert" className="mb-4 rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

        {!data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" aria-busy>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-3xl bg-white" />
            ))}
          </div>
        ) : (
          <>
            {/* KPI همیشه بالای صفحه */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Kpi label="درآمد امروز" icon={TrendingUp} color={C.blue} spark={dailySpark} sub={<><Num v={data.revenue.today.orders} /> سفارش • میانگین <Money value={data.revenue.today.aov} unit={false} /></>}>
                <Money value={data.revenue.today.revenue} className="text-2xl" />
              </Kpi>
              <Kpi label="درآمد این هفته" icon={TrendingUp} color={C.violet} sub={<><Num v={data.revenue.week.orders} /> سفارش • از شنبه</>}>
                <Money value={data.revenue.week.revenue} className="text-2xl" />
              </Kpi>
              <Kpi label="درآمد این ماه" icon={TrendingUp} color={C.pink} sub={<><Num v={data.revenue.month.orders} /> سفارش • ماه شمسی</>}>
                <Money value={data.revenue.month.revenue} className="text-2xl" />
              </Kpi>
              <Kpi label="نرخ تبدیل" icon={Users} color={C.mint} sub={<><Num v={data.funnel[3].sessions} /> سفارش از <Num v={data.traffic.sessions} /> نشست</>}>
                <Num v={pct(data.conversionRate)} />
              </Kpi>
              <Kpi label="رهاشدن سبد" icon={ShoppingBag} color={C.butter} sub={<><Num v={data.cart.abandoned} /> از <Num v={data.cart.carts} /> سبد • ≈ <Money value={data.cart.abandonedValue} unit={false} /></>}>
                <Num v={pct(data.cart.abandonmentRate)} />
              </Kpi>
            </div>

            {tab === 'overview' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card
                  title="روند درآمد"
                  hint="سفارش‌های ردنشده • مجموع مبلغ نهایی (تومان)"
                  className="lg:col-span-2"
                  action={
                    <div role="tablist" aria-label="نوع بازه" className="flex gap-1 rounded-full bg-muted p-1">
                      {([['daily', 'روزانه'], ['weekly', 'هفتگی'], ['monthly', 'ماهانه']] as const).map(([k, l]) => (
                        <button key={k} type="button" role="tab" aria-selected={series === k} onClick={() => setSeries(k)} className={cn('rounded-full px-3 py-1 text-xs font-bold', series === k ? 'bg-white shadow-sm' : 'text-[#8a7360]')}>
                          {l}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <RevenueChart key={series} points={data.revenue[series]} kind={series} accent={series === 'daily' ? C.blue : series === 'weekly' ? C.violet : C.pink} />
                </Card>

                <Card title="ریز تسویه" hint={`${data.rangeDays} روز اخیر`}>
                  <dl className="space-y-2.5 text-sm">
                    {([
                      ['جمع سفارش‌ها', data.revenue.ledger.subtotal, C.cocoa, false],
                      ['تخفیف امتیاز', -data.revenue.ledger.pointsDiscount, C.red, true],
                      ['تخفیف فروشگاه', -data.revenue.ledger.adminDiscount, C.red, true],
                      ['هزینه پیک / ارسال', data.revenue.ledger.courier, C.blue, false],
                      ['هزینه اضافه وزن کیک', data.revenue.ledger.overweight, C.butter, false],
                    ] as const).map(([l, v, c, signed]) => (
                      <div key={l} className="flex items-baseline justify-between gap-3">
                        <dt className="text-[#8a7360]">{l}</dt>
                        <dd style={{ color: c }}><Money value={v} signed={signed} /></dd>
                      </div>
                    ))}
                    <div className="flex items-baseline justify-between gap-3 rounded-2xl bg-butter/40 p-3 font-bold">
                      <dt>درآمد نهایی</dt>
                      <dd><Money value={data.revenue.ledger.revenue} /></dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#8a7360]">پرداخت‌شده (کیف پول)</dt>
                      <dd><Money value={data.revenue.ledger.collected} /></dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[#8a7360]">مانده قابل دریافت</dt>
                      <dd style={{ color: C.red }}><Money value={data.revenue.ledger.outstanding} /></dd>
                    </div>
                  </dl>
                </Card>
              </div>
            )}

            {tab === 'orders' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Card title="وضعیت سفارش‌ها" hint={`${data.rangeDays} روز اخیر`}>
                  <div className="flex flex-wrap items-center gap-6">
                    <Donut data={data.orders.byStatus} />
                    <ul className="min-w-48 flex-1 space-y-2.5 text-sm">
                      {data.orders.byStatus.length === 0 && <li className="text-[#8a7360]">سفارشی در این بازه نیست.</li>}
                      {[...data.orders.byStatus].sort((a, b) => b.count - a.count).map((s) => (
                        <li key={s.status} className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2">
                            <i className="size-3 rounded-full" style={{ background: STATUS_COLOR[s.status] }} />
                            {STATUS_SHORT[s.status]}
                          </span>
                          <span className="flex items-baseline gap-3">
                            <Num v={s.count} className="font-bold" />
                            <span className="hidden text-xs text-[#8a7360] sm:inline"><Money value={s.revenue} /></span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </Card>

                <Card title="پیگیری تحویل" hint="سفارش‌های فعال بر اساس روز تحویل">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Mini label="عقب‌افتاده" value={<Num v={data.orders.fulfillment.overdue} />} color={C.red} />
                    <Mini label="تحویل امروز" value={<Num v={data.orders.fulfillment.dueToday} />} color={C.blue} />
                    <Mini label="سفارش کیک" value={<Num v={data.orders.fulfillment.cakeOrders} />} color={C.pink} />
                    <Mini label="شیرینی / همان‌روز" value={<Num v={data.orders.fulfillment.quickOrders} />} color={C.mint} />
                  </div>
                  <p className="mt-3 text-xs text-[#8a7360]">
                    میانگین زمان ثبت تا ارسال/تحویل:{' '}
                    {data.orders.fulfillment.avgHoursToShip === null ? 'هنوز داده‌ای نیست' : <><Num v={data.orders.fulfillment.avgHoursToShip.toFixed(1)} className="font-bold text-cocoa" /> ساعت</>}
                  </p>
                  {data.orders.fulfillment.next7.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {data.orders.fulfillment.next7.map((d) => (
                        <li key={d.d} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3 text-xs">
                          <span className="text-[#8a7360]">{dayLabel(d.d)}</span>
                          <Bar ratio={d.count / Math.max(...data.orders.fulfillment.next7.map((x) => x.count))} color={C.violet} />
                          <Num v={d.count} className="text-end" />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}

            {tab === 'users' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card title="قیف تبدیل" hint="نشست‌های یکتا" className="lg:col-span-1">
                  <ol className="space-y-3.5">
                    {data.funnel.map((f, i) => {
                      const first = Math.max(1, data.funnel[0].sessions)
                      const prev = i === 0 ? null : data.funnel[i - 1].sessions
                      const drop = prev && prev > 0 ? 1 - f.sessions / prev : null
                      return (
                        <li key={f.key}>
                          <div className="mb-1 flex items-baseline justify-between text-xs">
                            <span>{FUNNEL_LABEL[f.key]}</span>
                            <span className="flex items-baseline gap-2">
                              {drop !== null && <span className="font-mono text-[10px]" style={{ color: C.red }} dir="ltr">−{pct(Math.max(0, drop))}</span>}
                              <Num v={f.sessions} className="font-bold" />
                            </span>
                          </div>
                          <Bar ratio={f.sessions / first} color={[C.blue, C.violet, C.pink, C.mint][i]} />
                        </li>
                      )
                    })}
                  </ol>
                </Card>

                <Card title="فعالیت کاربران" hint="بدون دادهٔ شخصی؛ احترام به Do-Not-Track" className="lg:col-span-2">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Mini label="بازدیدکنندهٔ یکتا" value={<Num v={data.traffic.visitors} />} color={C.blue} />
                    <Mini label="نشست‌ها" value={<Num v={data.traffic.sessions} />} color={C.violet} />
                    <Mini label="بازدید صفحه" value={<Num v={data.traffic.pageViews} />} color={C.pink} />
                    <Mini label="سفارش به‌ازای نشست" value={<Num v={data.traffic.sessions > 0 ? (data.funnel[3].sessions / data.traffic.sessions).toFixed(3) : '0.000'} />} color={C.mint} />
                  </div>
                  <div className="mt-5 grid items-end gap-5 sm:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-xs font-bold text-[#8a7360]">جدید در برابر بازگشتی</p>
                      {data.traffic.newVisitors + data.traffic.returningVisitors === 0 ? (
                        <p className="text-xs text-[#8a7360]">هنوز رخدادی ثبت نشده است.</p>
                      ) : (
                        <>
                          <div className="flex h-3 overflow-hidden rounded-full" style={{ background: C.track }} dir="ltr">
                            <span style={{ width: `${(data.traffic.newVisitors / (data.traffic.newVisitors + data.traffic.returningVisitors)) * 100}%`, background: C.blue }} />
                            <span style={{ width: `${(data.traffic.returningVisitors / (data.traffic.newVisitors + data.traffic.returningVisitors)) * 100}%`, background: C.violet }} />
                          </div>
                          <p className="mt-1.5 flex justify-between text-[11px] text-[#8a7360]">
                            <span>جدید <Num v={data.traffic.newVisitors} className="font-bold" /></span>
                            <span>بازگشتی <Num v={data.traffic.returningVisitors} className="font-bold" /></span>
                          </p>
                        </>
                      )}
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-bold text-[#8a7360]">نشست‌های روزانه</p>
                      <Spark values={data.traffic.daily.map((d) => d.sessions)} color={C.blue} />
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {tab === 'products' && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Card title="پرفروش‌ترین‌ها" hint="بر اساس تعداد فروش">
                  {data.products.topSold.length === 0 ? (
                    <p className="text-sm text-[#8a7360]">فروشی در این بازه ثبت نشده است.</p>
                  ) : (
                    <ul className="space-y-3.5">
                      {data.products.topSold.map((p, i) => (
                        <li key={p.key}>
                          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate"><Num v={i + 1} className="me-2 text-[#8a7360]" />{p.name}</span>
                            <span className="flex shrink-0 items-baseline gap-3 text-xs">
                              <span className="text-[#8a7360]"><Money value={p.revenue} /></span>
                              <Num v={`×${int.format(p.qty)}`} className="font-bold" />
                            </span>
                          </div>
                          <Bar ratio={p.qty / data.products.topSold[0].qty} color={C.pink} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card title="محبوبیت محصول" hint="کارت دیده‌شده در برابر افزودن به سبد">
                  {data.products.engagement.length === 0 ? (
                    <p className="text-sm text-[#8a7360]">هنوز بازدید یا افزودن به سبدی ثبت نشده است.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-[11px] text-[#8a7360]">
                            <th className="pb-2 text-start font-normal">محصول</th>
                            <th className="pb-2 text-end font-normal">بازدید</th>
                            <th className="pb-2 text-end font-normal">سبد</th>
                            <th className="pb-2 text-end font-normal">نرخ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.products.engagement.map((p) => (
                            <tr key={p.productId} className="border-t border-border">
                              <td className="max-w-40 truncate py-2 pe-2">{p.name}</td>
                              <td className="py-2 text-end"><Num v={p.views} /></td>
                              <td className="py-2 text-end"><Num v={p.adds} /></td>
                              <td className="py-2 text-end font-bold" style={{ color: p.addRate >= 0.25 ? C.mint : C.butter }}><Num v={pct(p.addRate)} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                <Card title="الگوی خرید: روز هفته" hint="تعداد سفارش (وقت تهران)">
                  <ul className="space-y-2">
                    {WEEKDAYS.map((d) => {
                      const n = data.trends.weekday[d.dow]
                      return (
                        <li key={d.name} className="grid grid-cols-[4.5rem_1fr_2.25rem] items-center gap-3 text-xs">
                          <span className="text-[#8a7360]">{d.name}</span>
                          <Bar ratio={n / maxDow} color={d.dow === 5 ? '#c9b8a3' : C.violet} />
                          <Num v={n} className="text-end" />
                        </li>
                      )
                    })}
                  </ul>
                </Card>

                <Card title="الگوی خرید: ساعت روز" hint="پررنگ‌تر = سفارش بیشتر">
                  <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12" dir="ltr">
                    {data.trends.hour.map((n, h) => (
                      <div key={h} title={`${String(h).padStart(2, '0')}:00 — ${n} سفارش`} className="flex aspect-square items-center justify-center rounded-lg font-mono text-[10px]" style={{ background: n === 0 ? C.track : `rgba(180,113,47,${0.2 + 0.8 * (n / maxHour)})`, color: n / maxHour > 0.55 ? '#fff' : C.mute }}>
                        {String(h).padStart(2, '0')}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{loading ? 'در حال به‌روزرسانی' : ''}</p>
    </main>
  )
}
