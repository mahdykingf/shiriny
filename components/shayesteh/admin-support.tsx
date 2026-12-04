'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Headset, Pencil, Plus, RotateCcw, Search, Send, Trash2, UserCheck, X } from 'lucide-react'
import { AGENT_ONLINE_WINDOW_SEC, AGENT_STATE_LABEL, CATEGORY_LABEL, MESSAGE_MAX, TICKET_STATUS_LABEL, type AdminAgent, type AdminTicketRow, type AgentState, type SupportMessage, type TicketStatus } from '@/lib/support'
import { toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CakeLoader } from './cake-loader'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Filter = TicketStatus | 'all'

const ME_KEY = 'shayesteh-support-me'
const COLORS = ['#e23b4e', '#2f9e8f', '#7a5af8', '#e08a1e', '#3b82f6', '#16a34a', '#db2777']
const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const STATE_DOT: Record<AgentState, string> = { online: 'bg-green-500', away: 'bg-amber-400', offline: 'bg-zinc-300' }
const when = (iso: string) => new Date(iso).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function Conversation({ api, ticket, meId, onChanged }: { api: Api; ticket: AdminTicketRow; meId: string; onChanged: () => void }) {
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [info, setInfo] = useState(ticket)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lastId = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)

  const pull = useCallback(async () => {
    try {
      const d = (await api(`/api/admin/support/${ticket.id}?since=${lastId.current}`)) as { ticket: AdminTicketRow; messages: SupportMessage[] }
      setInfo((p) => ({ ...p, ...d.ticket }))
      if (d.messages.length) {
        lastId.current = Math.max(lastId.current, ...d.messages.map((m) => m.id))
        setMessages((prev) => [...prev, ...d.messages.filter((m) => !prev.some((x) => x.id === m.id))])
      }
    } catch {
      /* نظرسنجی بعدی دوباره تلاش می‌کند */
    }
  }, [api, ticket.id])

  useEffect(() => {
    lastId.current = 0
    setMessages([])
    setInfo(ticket)
    void pull()
    const t = setInterval(() => document.visibilityState === 'visible' && void pull(), 4_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.id, pull])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  const act = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      await api(`/api/admin/support/${ticket.id}`, { method: 'POST', body: JSON.stringify(body) })
      await pull()
      onChanged()
      return true
    } catch {
      setError(body.action === 'reply' && !meId ? 'ابتدا بالا مشخص کنید شما کدام کارشناس هستید.' : 'انجام نشد؛ دوباره تلاش کنید.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const reply = async () => {
    const body = draft.trim()
    if (!body) return
    if (!meId) return setError('ابتدا بالا مشخص کنید شما کدام کارشناس هستید.')
    if (await act({ action: 'reply', agentId: meId, body })) setDraft('')
  }

  return (
    <div className="flex h-full min-h-[28rem] flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{info.subject}</p>
          <p className="text-xs text-muted-foreground">
            {info.name} • <bdi dir="ltr">{info.phone}</bdi> • <bdi dir="ltr">{info.code}</bdi> • {CATEGORY_LABEL[info.category] ?? info.category}
            {info.orderCode && <> • سفارش <bdi dir="ltr">{info.orderCode}</bdi></>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', info.status === 'open' ? 'bg-butter' : info.status === 'answered' ? 'bg-mint/60' : 'bg-muted')}>{TICKET_STATUS_LABEL[info.status]}</span>
          {info.status === 'closed' ? (
            <button type="button" disabled={busy} onClick={() => void act({ action: 'reopen' })} className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold shadow-sm"><RotateCcw className="size-3.5" aria-hidden />بازکردن</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void act({ action: 'close' })} className="flex items-center gap-1 rounded-full bg-cocoa px-3 py-1.5 text-xs font-bold text-cream"><CheckCircle2 className="size-3.5" aria-hidden />بستن</button>
          )}
        </div>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto bg-secondary/40 p-4" aria-live="polite">
        {messages.length === 0 && <CakeLoader size="sm" label="" />}
        {messages.map((m) =>
          m.sender === 'system' ? (
            <p key={m.id} className="mx-auto rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">{m.body}</p>
          ) : (
            <div key={m.id} className={cn('flex flex-col gap-0.5', m.sender === 'agent' ? 'items-start' : 'items-end')}>
              <span className="text-[11px] font-bold text-cocoa/70">{m.sender === 'agent' ? (m.agentName ?? 'کارشناس') : info.name}</span>
              <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-6', m.sender === 'agent' ? 'bg-cocoa text-cream' : 'bg-white shadow-sm')}>{m.body}</p>
              <span className="text-[10px] text-muted-foreground" suppressHydrationWarning>{when(m.at)}</span>
            </div>
          ),
        )}
      </div>

      {error && <p role="alert" className="px-4 pt-2 text-xs font-bold text-destructive">{error}</p>}
      <form className="flex items-end gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void reply() }}>
        <textarea
          rows={2}
          value={draft}
          maxLength={MESSAGE_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void reply() } }}
          placeholder="پاسخ… (Ctrl+Enter برای ارسال)"
          aria-label="پاسخ"
          className={cn(inputCls, 'resize-none')}
        />
        <button type="submit" disabled={busy || !draft.trim()} className="flex items-center gap-2 rounded-full bg-cocoa px-4 py-2.5 text-sm font-bold text-cream disabled:opacity-50">
          <Send className="size-4 rtl:-scale-x-100" aria-hidden />ارسال
        </button>
      </form>
    </div>
  )
}

function AgentForm({ api, agent, onDone }: { api: Api; agent?: AdminAgent; onDone: () => void }) {
  const [name, setName] = useState(agent?.name ?? '')
  const [title, setTitle] = useState(agent?.title ?? '')
  const [color, setColor] = useState(agent?.color ?? COLORS[0])
  const [err, setErr] = useState('')
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    try {
      await api('/api/admin/support/agents', { method: 'PUT', body: JSON.stringify({ id: agent?.id, name, title, color }) })
      onDone()
    } catch {
      setErr('ذخیره نشد؛ نام را بررسی کنید.')
    }
  }
  return (
    <form onSubmit={save} className="flex flex-wrap items-end gap-2 rounded-2xl border-2 border-dashed border-border p-3">
      <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs font-bold">نام<input className={inputCls} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs font-bold">سمت<input className={inputCls} value={title} maxLength={40} placeholder="مثلاً کارشناس سفارش" onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="رنگ">
        {COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)} className={cn('size-6 rounded-full border-2', color === c ? 'border-cocoa' : 'border-transparent')} style={{ backgroundColor: c }} />
        ))}
      </div>
      <button type="submit" className="rounded-full bg-cocoa px-4 py-2 text-sm font-bold text-cream">{agent ? 'ذخیره' : 'افزودن'}</button>
      <button type="button" onClick={onDone} className="rounded-full bg-muted px-3 py-2 text-sm">لغو</button>
      {err && <p role="alert" className="w-full text-xs font-bold text-destructive">{err}</p>}
    </form>
  )
}

/**
 * owner=true: همهٔ کارشناسان (افزودن/ویرایش/حذف/«من هستم»).
 * owner=false: فقط پروفایل کارشناسِ خودِ همکار (سرور هم همین را اجرا می‌کند)؛ کارشناسان دیگر را نمی‌بیند و ویرایش نمی‌کند.
 */
export function AdminSupport({ api, owner = false }: { api: Api; owner?: boolean }) {
  const [tickets, setTickets] = useState<AdminTicketRow[]>([])
  const [agents, setAgents] = useState<AdminAgent[]>([])
  const [stats, setStats] = useState({ open: 0, answered: 0, closed: 0 })
  const [filter, setFilter] = useState<Filter>('open')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [meId, setMeId] = useState('')
  const [myState, setMyState] = useState<AgentState>('offline')

  const load = useCallback(async () => {
    try {
      const d = (await api(`/api/admin/support?status=${filter}&q=${encodeURIComponent(q)}`)) as { tickets: AdminTicketRow[]; agents: AdminAgent[]; stats: typeof stats }
      setTickets(d.tickets)
      setAgents(d.agents)
      setStats(d.stats)
      // همکار غیرمالک همیشه همان کارشناسِ خودش است (نه مقدار ذخیره‌شدهٔ مرورگر که ممکن است از حساب دیگری مانده باشد)
      if (!owner && d.agents[0]) setMeId(d.agents[0].id)
    } catch {
      /* خطای موقت؛ نظرسنجی بعدی */
    } finally {
      setLoaded(true)
    }
  }, [api, filter, q, owner])

  useEffect(() => {
    if (!owner) return
    try {
      setMeId(localStorage.getItem(ME_KEY) ?? '')
    } catch {
      /* ignore */
    }
  }, [])
  useEffect(() => {
    const t = setTimeout(() => void load(), q ? 300 : 0)
    const poll = setInterval(() => document.visibilityState === 'visible' && void load(), 8_000)
    return () => {
      clearTimeout(t)
      clearInterval(poll)
    }
  }, [load, q])

  // وضعیت من از روی فهرست کارشناسان (حضور واقعی) خوانده می‌شود
  useEffect(() => {
    const me = agents.find((a) => a.id === meId)
    if (me && me.state !== 'offline') setMyState(me.state)
  }, [agents, meId])

  // علامت حضور: هر ۳۰ ثانیه تا وقتی این تب باز و وضعیت «آنلاین/مشغول» است
  useEffect(() => {
    if (!meId || myState === 'offline') return
    const beat = () => void api('/api/admin/support/presence', { method: 'POST', body: JSON.stringify({ agentId: meId, status: myState }) }).catch(() => {})
    beat()
    const t = setInterval(beat, Math.min(30, AGENT_ONLINE_WINDOW_SEC / 3) * 1000)
    // با بستن/ترک پنل، فوراً آفلاین شو (best-effort)
    const off = () => navigator.sendBeacon?.('/api/admin/support/presence', new Blob([JSON.stringify({ agentId: meId, status: 'offline' })], { type: 'application/json' }))
    window.addEventListener('pagehide', off)
    return () => {
      clearInterval(t)
      window.removeEventListener('pagehide', off)
    }
  }, [api, meId, myState])

  const chooseMe = (id: string) => {
    setMeId(id)
    if (!owner) return
    try {
      localStorage.setItem(ME_KEY, id)
    } catch {
      /* ignore */
    }
    setMyState('offline')
  }

  const setState = async (s: AgentState) => {
    if (!meId) return
    setMyState(s)
    await api('/api/admin/support/presence', { method: 'POST', body: JSON.stringify({ agentId: meId, status: s }) }).catch(() => {})
    void load()
  }

  const removeAgent = async (a: AdminAgent) => {
    if (!window.confirm(`کارشناس «${a.name}» حذف شود؟ پیام‌های قبلی او باقی می‌مانند.`)) return
    await api(`/api/admin/support/agents?id=${encodeURIComponent(a.id)}`, { method: 'DELETE' }).catch(() => {})
    if (meId === a.id) chooseMe('')
    void load()
  }

  const current = tickets.find((t) => t.id === selected) ?? null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      {/* ستون راست: کارشناسان + فهرست */}
      <div className="flex min-w-0 flex-col gap-4">
        <section className="rounded-3xl bg-white p-4 soft-shadow">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold"><Headset className="size-4" aria-hidden />{owner ? 'کارشناسان پشتیبانی' : 'پروفایل پشتیبان من'}</h2>
            {owner && <button type="button" onClick={() => setEditing('new')} className="flex items-center gap-1 rounded-full bg-butter px-3 py-1.5 text-xs font-bold"><Plus className="size-3.5" aria-hidden />افزودن</button>}
          </div>
          {editing === 'new' && <div className="mb-3"><AgentForm api={api} onDone={() => { setEditing(null); void load() }} /></div>}
          {agents.length === 0 && editing !== 'new' && <p className="rounded-2xl bg-muted p-3 text-xs text-muted-foreground">هنوز کارشناسی تعریف نشده. اولین کارشناس را اضافه کنید؛ بدون کارشناس آنلاین، مشتری فقط می‌تواند تیکت ثبت کند.</p>}
          <ul className="flex flex-col gap-2">
            {agents.map((a) => (
              <li key={a.id}>
                {editing === a.id ? (
                  <AgentForm api={api} agent={a} onDone={() => { setEditing(null); void load() }} />
                ) : (
                  <div className={cn('flex items-center gap-2 rounded-2xl p-2', meId === a.id ? 'bg-butter/40 ring-2 ring-cocoa/30' : 'bg-muted/50')}>
                    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: a.color }} aria-hidden>
                      {Array.from(a.name)[0]}
                      <span className={cn('absolute -bottom-0.5 -end-0.5 size-3 rounded-full border-2 border-white', STATE_DOT[a.state])} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{a.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{a.title || '—'} • {AGENT_STATE_LABEL[a.state]}</p>
                    </div>
{owner && (
                    <button type="button" onClick={() => chooseMe(a.id)} aria-pressed={meId === a.id} aria-label={`من ${a.name} هستم`} className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold', meId === a.id ? 'bg-cocoa text-cream' : 'bg-white shadow-sm')}>
                      <UserCheck className="size-3.5" aria-hidden />{meId === a.id ? 'شما' : 'من هستم'}
                    </button>
                    )}
                    <button type="button" onClick={() => setEditing(a.id)} aria-label="ویرایش" className="rounded-full p-1.5 hover:bg-white"><Pencil className="size-3.5" aria-hidden /></button>
{owner && (
                    <button type="button" onClick={() => void removeAgent(a)} aria-label="حذف" className="rounded-full p-1.5 text-destructive hover:bg-white"><Trash2 className="size-3.5" aria-hidden /></button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {meId && agents.some((a) => a.id === meId) && (
            <div className="mt-3 flex items-center gap-1.5 rounded-full bg-muted p-1" role="radiogroup" aria-label="وضعیت حضور من">
              {(['online', 'away', 'offline'] as AgentState[]).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={myState === s} onClick={() => void setState(s)} className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold', myState === s ? 'bg-cocoa text-cream' : '')}>
                  <span className={cn('size-2 rounded-full', STATE_DOT[s])} aria-hidden />{AGENT_STATE_LABEL[s]}
                </button>
              ))}
            </div>
          )}
          {meId && myState !== 'offline' && <p className="mt-2 text-[11px] text-muted-foreground">تا وقتی این تب باز است «{AGENT_STATE_LABEL[myState]}» می‌مانید؛ با بستن پنل خودکار آفلاین می‌شوید.</p>}
          {owner && !meId && agents.length > 0 && <p className="mt-2 text-[11px] text-muted-foreground">برای پاسخ‌دادن و آنلاین‌شدن، «من هستم» را روی نام خود بزنید.</p>}
        </section>

        <section className="rounded-3xl bg-white p-4 soft-shadow">
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist">
            {([['open', 'در انتظار پاسخ', stats.open], ['answered', 'پاسخ‌داده‌شده', stats.answered], ['closed', 'بسته', stats.closed], ['all', 'همه', stats.open + stats.answered + stats.closed]] as [Filter, string, number][]).map(([id, label, n]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold', filter === id ? 'bg-cocoa text-cream' : 'bg-muted')}>
                {label}<span className={cn('rounded-full px-1.5', filter === id ? 'bg-white/20' : 'bg-white')}>{toFa(n)}</span>
              </button>
            ))}
          </div>
          <label className="relative mb-3 block">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input className={cn(inputCls, 'ps-9')} placeholder="جست‌وجو: نام، موبایل، کد تیکت" aria-label="جست‌وجو" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {!loaded ? (
            <CakeLoader size="sm" label="" />
          ) : tickets.length === 0 ? (
            <p className="rounded-2xl bg-muted p-4 text-center text-xs text-muted-foreground">موردی نیست.</p>
          ) : (
            <ul className="flex max-h-[34rem] flex-col gap-2 overflow-y-auto">
              {tickets.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setSelected(t.id)} className={cn('flex w-full flex-col gap-1 rounded-2xl p-3 text-start', selected === t.id ? 'bg-butter/50 ring-2 ring-cocoa/30' : 'bg-muted/50 hover:bg-muted')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
                        {t.status === 'open' && <span className="size-2 shrink-0 rounded-full bg-candy" aria-label="نیازمند پاسخ" />}
                        <span className="truncate">{t.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold">{t.channel === 'chat' ? 'گفتگوی زنده' : 'تیکت'}</span>
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{t.lastSender === 'agent' ? 'شما: ' : ''}{t.lastBody}</span>
                    <span className="flex items-center justify-between text-[10px] text-muted-foreground"><bdi dir="ltr">{t.code}</bdi><span suppressHydrationWarning>{when(t.updatedAt)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ستون چپ: گفتگو */}
      <section className="min-w-0 overflow-hidden rounded-3xl bg-white soft-shadow">
        {current ? (
          <div className="relative h-full">
            <button type="button" onClick={() => setSelected(null)} aria-label="بستن گفتگو" className="absolute end-2 top-2 z-10 rounded-full p-1.5 hover:bg-muted lg:hidden"><X className="size-4" aria-hidden /></button>
            <Conversation key={current.id} api={api} ticket={current} meId={meId} onChanged={() => void load()} />
          </div>
        ) : (
          <div className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
            <Headset className="size-10 opacity-40" aria-hidden />
            یک گفتگو یا تیکت را از فهرست انتخاب کنید.
          </div>
        )}
      </section>
    </div>
  )
}
