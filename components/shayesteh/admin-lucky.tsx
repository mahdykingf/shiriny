'use client'

import { CakeLoader } from './cake-loader'
import { useCallback, useEffect, useState } from 'react'
import { Loader2, Play, Plus, RefreshCw, Save, Trash2, Trophy, Users } from 'lucide-react'
import { persianDate, toFa, uid } from '@/lib/format'
import { WHEEL_MAX_PRIZES, WHEEL_MIN_PRIZES, totalWeight, type WheelConfig, type WheelKind, type WheelPrize } from '@/lib/lucky'
import { cn } from '@/lib/utils'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const when = (iso: string) => persianDate(iso, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

type Draw = {
  id: string
  title: string
  prize: string
  status: 'open' | 'drawn' | 'cancelled'
  entries: number
  createdAt: string
  drawnAt: string | null
  revealAt: string | null
  winnerName: string | null
  winnerPhone: string | null
}
type Entry = { name: string; phone: string; at: string }
type Spin = { name: string; phone: string; label: string; kind: WheelKind; code: string | null; at: string }

const STATUS: Record<Draw['status'], { label: string; cls: string }> = {
  open: { label: 'ثبت‌نام باز', cls: 'bg-mint' },
  drawn: { label: 'قرعه‌کشی شد', cls: 'bg-butter' },
  cancelled: { label: 'لغو شده', cls: 'bg-muted' },
}

/* ───────── قرعه‌کشی ───────── */
function LotteryAdmin({ api }: { api: Api }) {
  const [draws, setDraws] = useState<Draw[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState('')
  const [prize, setPrize] = useState('')
  const [reveal, setReveal] = useState(12)
  const [open, setOpen] = useState<{ id: string; entries: Entry[] } | null>(null)
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      const data = (await api('/api/admin/lottery')) as { draws: Draw[] }
      setDraws(data.draws)
      setError('')
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setError('دریافت قرعه‌کشی‌ها انجام نشد.')
    } finally {
      setLoading(false)
    }
  }, [api])

  useEffect(() => {
    void load()
    // تعداد شرکت‌کنندگان زنده به‌روز شود
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 8000)
    return () => clearInterval(t)
  }, [load])

  async function act(body: Record<string, unknown>, id = '') {
    setBusyId(id)
    setError('')
    setNotice('')
    try {
      const res = (await api('/api/admin/lottery', { method: 'POST', body: JSON.stringify(body) })) as { winner?: { name: string; phone: string } }
      if (body.action === 'draw' && res.winner) setNotice(`قرعه‌کشی شروع شد؛ برنده: ${res.winner.name} (${res.winner.phone}) — برای بینندگان بعد از شمارش معکوس نمایش داده می‌شود.`)
      await load()
      return true
    } catch (e) {
      const m = (e as Error).message
      if (m !== 'unauthorized') setError(m.startsWith('HTTP 409') ? 'این قرعه‌کشی قبلاً انجام یا لغو شده است.' : m.startsWith('HTTP 400') ? 'عملیات انجام نشد (شاید هنوز شرکت‌کننده‌ای نیست).' : 'عملیات انجام نشد.')
      return false
    } finally {
      setBusyId('')
    }
  }

  async function showEntries(id: string) {
    if (open?.id === id) return setOpen(null)
    try {
      const data = (await api(`/api/admin/lottery?entries=${encodeURIComponent(id)}`)) as { entries: Entry[] }
      setOpen({ id, entries: data.entries })
    } catch {
      setError('دریافت شرکت‌کنندگان انجام نشد.')
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-white p-5 soft-shadow" aria-labelledby="adm-lottery">
      <h3 id="adm-lottery" className="font-display text-2xl">قرعه‌کشی زنده</h3>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await act({ action: 'create', title, prize })) {
            setTitle('')
            setPrize('')
          }
        }}
      >
        <input className={inputCls} placeholder="عنوان (مثلاً قرعه‌کشی آذر)" aria-label="عنوان قرعه‌کشی" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} required />
        <input className={inputCls} placeholder="جایزه (مثلاً کیک تولد ۲ کیلویی)" aria-label="جایزه" value={prize} maxLength={120} onChange={(e) => setPrize(e.target.value)} required />
        <button type="submit" className="flex items-center justify-center gap-1 rounded-full bg-cocoa px-5 py-2 text-sm font-bold text-cream"><Plus className="size-4" aria-hidden /> ایجاد</button>
      </form>
      <label className="flex w-fit items-center gap-2 text-xs font-bold">
        شمارش معکوس تا اعلام برنده (ثانیه)
        <input type="number" min={3} max={60} value={reveal} onChange={(e) => setReveal(Math.min(60, Math.max(3, Number(e.target.value) || 12)))} className={cn(inputCls, 'w-20')} dir="ltr" />
      </label>

      {notice && <p role="status" className="rounded-2xl bg-mint/50 p-3 text-sm font-medium">{notice}</p>}
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

      {loading ? (
        <CakeLoader size="sm" label="در حال بارگذاری…" />
      ) : draws.length === 0 ? (
        <p className="rounded-2xl bg-muted p-5 text-center text-sm text-muted-foreground">هنوز قرعه‌کشی‌ای نساخته‌اید. بینندگان فقط آخرین قرعه‌کشی غیرلغوشده را در صفحهٔ «گردونه و قرعه‌کشی» می‌بینند.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {draws.map((d) => (
            <li key={d.id} className="rounded-2xl border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{d.title}</p>
                  <p className="text-xs text-muted-foreground">جایزه: {d.prize} • ساخته‌شده {when(d.createdAt)}</p>
                </div>
                <span className={cn('rounded-full px-3 py-1 text-xs font-bold', STATUS[d.status].cls)}>{STATUS[d.status].label}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <button type="button" onClick={() => void showEntries(d.id)} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-bold">
                  <Users className="size-4" aria-hidden /> {toFa(d.entries)} شرکت‌کننده
                </button>
                {d.status === 'open' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === d.id || d.entries === 0}
                      onClick={() => window.confirm(`قرعه‌کشی «${d.title}» همین حالا برای همهٔ بینندگان زنده شروع شود؟`) && void act({ action: 'draw', id: d.id, revealSeconds: reveal }, d.id)}
                      className="flex items-center gap-1.5 rounded-full bg-cocoa px-4 py-1.5 text-xs font-bold text-cream disabled:opacity-50"
                    >
                      {busyId === d.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />} شروع قرعه‌کشی زنده
                    </button>
                    <button type="button" onClick={() => void act({ action: 'cancel', id: d.id }, d.id)} className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold">لغو</button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => window.confirm('این قرعه‌کشی و فهرست شرکت‌کنندگانش حذف شود؟') && void act({ action: 'delete', id: d.id }, d.id)}
                  className="ms-auto rounded-full p-2 text-destructive hover:bg-destructive/10"
                  aria-label={`حذف ${d.title}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              {d.status === 'drawn' && d.winnerName && (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-butter/60 p-2.5 text-sm font-bold">
                  <Trophy className="size-4" aria-hidden /> برنده: {d.winnerName} • <bdi dir="ltr">{d.winnerPhone}</bdi>
                </p>
              )}
              {open?.id === d.id && (
                <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-xl bg-muted/60 p-3 text-xs">
                  {open.entries.length === 0 && <li className="text-muted-foreground">هنوز کسی شرکت نکرده است.</li>}
                  {open.entries.map((e) => (
                    <li key={e.phone} className="flex justify-between gap-3">
                      <span>{e.name}</span>
                      <span className="text-muted-foreground" dir="ltr">{e.phone}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ───────── گردونه شانس ───────── */
function WheelAdmin({ api }: { api: Api }) {
  const [config, setConfig] = useState<WheelConfig | null>(null)
  const [spins, setSpins] = useState<Spin[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const data = (await api('/api/admin/wheel')) as { config: WheelConfig; spins: Spin[]; counts: Record<string, number> }
      setConfig((cur) => (cur && dirty ? cur : data.config))
      setSpins(data.spins)
      setCounts(data.counts)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setError('دریافت تنظیمات گردونه انجام نشد.')
    }
  }, [api, dirty])

  useEffect(() => {
    void load()
  }, [load])

  const edit = (fn: (c: WheelConfig) => WheelConfig) => {
    setConfig((c) => (c ? fn(c) : c))
    setDirty(true)
    setNotice('')
  }
  const setPrize = (id: string, patch: Partial<WheelPrize>) => edit((c) => ({ ...c, prizes: c.prizes.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))

  async function save() {
    if (!config) return
    setSaving(true)
    setError('')
    try {
      await api('/api/admin/wheel', { method: 'PUT', body: JSON.stringify(config) })
      setDirty(false)
      setNotice('تنظیمات گردونه ذخیره شد.')
    } catch (e) {
      const m = (e as Error).message
      if (m !== 'unauthorized') setError(m.startsWith('HTTP 400') ? 'تنظیمات نامعتبر است: عنوان همهٔ جایزه‌ها را پر کنید و حداقل یک جایزه وزن شانس داشته باشد.' : 'ذخیره انجام نشد.')
    } finally {
      setSaving(false)
    }
  }

  async function newCampaign() {
    if (!window.confirm('دورهٔ جدید شروع شود؟ همهٔ کاربران دوباره می‌توانند گردونه را بچرخانند (کدهای قبلی معتبر می‌مانند).')) return
    try {
      await api('/api/admin/wheel', { method: 'POST', body: JSON.stringify({ action: 'reset' }) })
      setDirty(false)
      setNotice('دورهٔ جدید شروع شد.')
      await load()
    } catch {
      setError('شروع دورهٔ جدید انجام نشد.')
    }
  }

  if (!config) return <section className="rounded-3xl bg-white p-8 text-center soft-shadow"><CakeLoader size="sm" label="در حال بارگذاری…" /></section>
  const total = totalWeight(config.prizes)

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-white p-5 soft-shadow" aria-labelledby="adm-wheel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="adm-wheel" className="font-display text-2xl">گردونه شانس</h3>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={config.active} onChange={(e) => edit((c) => ({ ...c, active: e.target.checked }))} className="size-5 accent-[var(--cocoa)]" />
          {config.active ? 'فعال (قابل چرخش)' : 'غیرفعال'}
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-bold">
          عنوان گردونه
          <input className={inputCls} value={config.title} maxLength={60} onChange={(e) => edit((c) => ({ ...c, title: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold">
          اعتبار کد تخفیف برندگان (روز)
          <input className={inputCls} type="number" min={1} max={365} dir="ltr" value={config.validityDays} onChange={(e) => edit((c) => ({ ...c, validityDays: Math.min(365, Math.max(1, Number(e.target.value) || 1)) }))} />
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-start text-xs text-muted-foreground">
            <tr>
              <th className="p-2 text-start">رنگ</th><th className="p-2 text-start">عنوان روی گردونه</th><th className="p-2 text-start">نوع</th>
              <th className="p-2 text-start">مقدار</th><th className="p-2 text-start">وزن شانس</th><th className="p-2 text-start">احتمال</th><th className="p-2 text-start">برنده‌ها</th><th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {config.prizes.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-2"><input type="color" aria-label={`رنگ ${p.label}`} value={p.color} onChange={(e) => setPrize(p.id, { color: e.target.value })} className="size-9 cursor-pointer rounded-lg border-0 bg-transparent" /></td>
                <td className="p-2"><input className={inputCls} aria-label="عنوان جایزه" value={p.label} maxLength={40} onChange={(e) => setPrize(p.id, { label: e.target.value })} /></td>
                <td className="p-2">
                  <select className={inputCls} aria-label="نوع جایزه" value={p.kind} onChange={(e) => setPrize(p.id, { kind: e.target.value as WheelKind, value: e.target.value === 'percent' ? 10 : e.target.value === 'amount' ? 30000 : 0 })}>
                    <option value="none">پوچ</option>
                    <option value="percent">تخفیف درصدی</option>
                    <option value="amount">تخفیف تومانی</option>
                  </select>
                </td>
                <td className="p-2">
                  <input className={cn(inputCls, p.kind === 'none' && 'opacity-40')} aria-label="مقدار تخفیف" type="number" dir="ltr" disabled={p.kind === 'none'} min={p.kind === 'percent' ? 1 : 1000} max={p.kind === 'percent' ? 50 : 10_000_000} value={p.value} onChange={(e) => setPrize(p.id, { value: Number(e.target.value) || 0 })} />
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">{p.kind === 'percent' ? 'درصد (۱ تا ۵۰)' : p.kind === 'amount' ? 'تومان' : ''}</span>
                </td>
                <td className="p-2"><input className={cn(inputCls, 'w-24')} aria-label="وزن شانس" type="number" min={0} max={1000} dir="ltr" value={p.weight} onChange={(e) => setPrize(p.id, { weight: Math.min(1000, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></td>
                <td className="p-2 text-xs font-bold">{total > 0 ? `${toFa(Math.round((p.weight / total) * 1000) / 10)}٪` : '—'}</td>
                <td className="p-2 text-xs">{toFa(counts[p.id] ?? 0)}</td>
                <td className="p-2">
                  <button type="button" disabled={config.prizes.length <= WHEEL_MIN_PRIZES} onClick={() => edit((c) => ({ ...c, prizes: c.prizes.filter((x) => x.id !== p.id) }))} className="rounded-full p-2 text-destructive hover:bg-destructive/10 disabled:opacity-30" aria-label={`حذف ${p.label}`}><Trash2 className="size-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={config.prizes.length >= WHEEL_MAX_PRIZES} onClick={() => edit((c) => ({ ...c, prizes: [...c.prizes, { id: uid('p'), label: 'جایزهٔ جدید', kind: 'percent', value: 10, weight: 10, color: '#ffd37a' }] }))} className="flex items-center gap-1 rounded-full bg-butter px-4 py-2 text-xs font-bold disabled:opacity-50">
          <Plus className="size-4" aria-hidden /> افزودن جایزه
        </button>
        <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="flex items-center gap-1.5 rounded-full bg-cocoa px-5 py-2 text-sm font-bold text-cream disabled:opacity-50">
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} ذخیرهٔ تنظیمات
        </button>
        <button type="button" onClick={() => void newCampaign()} className="ms-auto flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-xs font-bold">
          <RefreshCw className="size-4" aria-hidden /> شروع دورهٔ جدید
        </button>
      </div>
      <p className="text-xs leading-6 text-muted-foreground">
        احتمال هر جایزه = وزن آن ÷ جمع وزن‌ها. هر شماره در هر دوره یک‌بار می‌چرخاند. برندهٔ تخفیف‌دار یک کد اختصاصی و یک‌بارمصرف می‌گیرد که در «کدهای تخفیف» هم دیده می‌شود. نتیجه همیشه سمت سرور تعیین می‌شود.
      </p>
      {notice && <p role="status" className="rounded-2xl bg-mint/50 p-3 text-sm font-medium">{notice}</p>}
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

      <div>
        <h4 className="mb-2 flex items-center justify-between text-sm font-bold">
          چرخش‌های اخیر این دوره
          <button type="button" onClick={() => void load()} className="rounded-full bg-muted px-3 py-1 text-xs">تازه‌سازی</button>
        </h4>
        <div className="max-h-64 overflow-auto rounded-xl bg-muted/50">
          <table className="w-full min-w-[560px] text-xs">
            <tbody>
              {spins.length === 0 && <tr><td className="p-4 text-center text-muted-foreground">هنوز کسی نچرخانده است.</td></tr>}
              {spins.map((s, i) => (
                <tr key={`${s.phone}-${i}`} className="border-t border-border/60 first:border-0">
                  <td className="p-2 font-bold">{s.name}</td>
                  <td className="p-2" dir="ltr">{s.phone}</td>
                  <td className="p-2">{s.label}</td>
                  <td className="p-2 font-mono" dir="ltr">{s.code ?? '—'}</td>
                  <td className="p-2 text-muted-foreground">{when(s.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

export function AdminLucky({ api }: { api: Api }) {
  return (
    <div className="flex flex-col gap-5">
      <LotteryAdmin api={api} />
      <WheelAdmin api={api} />
    </div>
  )
}
