'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowRight, CheckCircle2, Headset, Loader2, MessageCircle, Search, Send, Ticket, X } from 'lucide-react'
import { MESSAGE_MAX, TICKET_CATEGORIES, TICKET_STATUS_LABEL, normalizeTicketCode, type PublicAgent, type SupportMessage, type TicketSummary } from '@/lib/support'
import { normalizeDigits, toFa } from '@/lib/format'
import { useStore } from '@/lib/store'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'
import { cn } from '@/lib/utils'
import { useKeyboardInset } from '@/lib/use-keyboard-inset'
import { CakeLoader } from './cake-loader'

const KEY = 'shayesteh-support'
type Saved = { id: string; code: string; auth: { token: string } | { code: string; phone: string } }
type View = 'home' | 'chat' | 'new' | 'lookup' | 'thread'

const read = (): Saved | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return v && typeof v.id === 'string' ? v : null
  } catch {
    return null
  }
}
const write = (v: Saved | null) => {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v))
    else localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

const post = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, data }
}

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'

function Avatar({ a, size = 'size-9' }: { a: Pick<PublicAgent, 'name' | 'color'>; size?: string }) {
  return (
    <span className={cn('relative flex shrink-0 items-center justify-center rounded-full text-sm font-bold text-white', size)} style={{ backgroundColor: a.color }} aria-hidden>
      {Array.from(a.name)[0]}
    </span>
  )
}

function Dot({ state }: { state: PublicAgent['state'] }) {
  return <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', state === 'online' ? 'bg-green-500' : state === 'away' ? 'bg-amber-400' : 'bg-zinc-300')} />
}

/** حباب پیام (مشترک بین ویجت مشتری و پنل مدیر از نظر ظاهر؛ اینجا از دید مشتری) */
function Bubble({ m }: { m: SupportMessage }) {
  if (m.sender === 'system') return <p className="mx-auto max-w-[90%] rounded-full bg-muted px-3 py-1 text-center text-[11px] text-muted-foreground">{m.body}</p>
  const mine = m.sender === 'customer'
  return (
    <div className={cn('flex flex-col gap-0.5', mine ? 'items-start' : 'items-end')}>
      {!mine && m.agentName && <span className="text-[11px] font-bold text-cocoa/70">{m.agentName}</span>}
      <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-6', mine ? 'rounded-ss-sm bg-cocoa text-cream' : 'rounded-se-sm bg-white shadow-sm')}>{m.body}</p>
      <span className="text-[10px] text-muted-foreground" suppressHydrationWarning>{new Date(m.at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
  )
}

export function SupportWidget() {
  const pathname = usePathname()
  const { user } = useStore()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('home')
  const [agents, setAgents] = useState<PublicAgent[] | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)

  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [ticket, setTicket] = useState<TicketSummary | null>(null)
  const [online, setOnline] = useState(0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  // true: فرم «شروع گفتگوی زنده»؛ false: فرم «ثبت تیکت»
  const [chatIntent, setChatIntent] = useState(false)
  const [error, setError] = useState('')
  const lastId = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const kb = useKeyboardInset()

  // فرم‌ها
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [category, setCategory] = useState<string>('order')
  const [subject, setSubject] = useState('')
  const [orderCode, setOrderCode] = useState('')
  const [text, setText] = useState('')
  const [lkCode, setLkCode] = useState('')
  const [lkPhone, setLkPhone] = useState('')

  useEffect(() => setSaved(read()), [])
  useEffect(() => {
    if (user) {
      setName((n) => n || user.name)
      setPhone((p) => p || user.phone)
    }
  }, [user])

  const loadAgents = useCallback(async () => {
    try {
      const r = await fetch('/api/support/agents', { cache: 'no-store' })
      const d = (await r.json()) as { agents: PublicAgent[]; online: number }
      setAgents(d.agents)
      setOnline(d.online)
    } catch {
      setAgents((a) => a ?? [])
    }
  }, [])

  // کارشناسان: وقتی پنل باز است هر ۲۰ ثانیه تازه می‌شود
  useEffect(() => {
    if (!open) return
    void loadAgents()
    const t = setInterval(() => document.visibilityState === 'visible' && void loadAgents(), 20_000)
    return () => clearInterval(t)
  }, [open, loadAgents])

  const sync = useCallback(
    async (s: Saved, send?: string) => {
      const { ok, status, data } = await post(`/api/support/tickets/${s.id}`, { auth: s.auth, action: send ? 'send' : 'poll', since: lastId.current, body: send })
      if (!ok) {
        if (status === 404) {
          write(null)
          setSaved(null)
          setView('home')
          setError('این گفتگو پیدا نشد.')
        } else if (send) setError(typeof data.error === 'string' && data.error !== 'server_error' && data.error !== 'rate_limited' ? data.error : 'ارسال نشد؛ دوباره تلاش کنید.')
        return false
      }
      const incoming = (data.messages as SupportMessage[]) ?? []
      if (incoming.length) {
        lastId.current = Math.max(lastId.current, ...incoming.map((m) => m.id))
        setMessages((prev) => [...prev, ...incoming.filter((m) => !prev.some((p) => p.id === m.id))])
      }
      setTicket(data.ticket as TicketSummary)
      setOnline(Number(data.online) || 0)
      return true
    },
    [],
  )

  // نظرسنجی پیام‌ها: هر ۵ ثانیه وقتی گفتگو باز و تب دیده می‌شود
  const active = open && (view === 'chat' || view === 'thread') && saved
  useEffect(() => {
    if (!active || !saved) return
    void sync(saved)
    const t = setInterval(() => document.visibilityState === 'visible' && void sync(saved), 5_000)
    return () => clearInterval(t)
  }, [active, saved, sync])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, view])

  const openThread = (s: Saved, v: View) => {
    lastId.current = 0
    setMessages([])
    setTicket(null)
    setSaved(s)
    setError('')
    setView(v)
  }

  const submitNew = async (channel: 'chat' | 'ticket') => {
    setError('')
    setBusy(true)
    try {
      const { ok, status, data } = await post('/api/support/tickets', { channel, name, phone: normalizeDigits(phone), category, subject, orderCode, message: text })
      if (!ok) {
        setError(status === 409 && data.error === 'no_agents_online' ? 'همین الان کارشناس آنلاین نداریم؛ لطفاً تیکت ثبت کنید تا در اولین فرصت پاسخ بدهیم.' : status === 429 ? 'تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید.' : String(data.error ?? 'ثبت نشد؛ دوباره تلاش کنید.'))
        if (status === 409) void loadAgents()
        return
      }
      const s: Saved = { id: String(data.id), code: String(data.code), auth: { token: String(data.token) } }
      write(s)
      setText('')
      setSubject('')
      openThread(s, channel === 'chat' ? 'chat' : 'thread')
    } catch {
      setError('ارتباط با سرور برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }

  const submitLookup = async () => {
    setError('')
    const code = normalizeTicketCode(lkCode)
    const p = normalizeDigits(lkPhone).replace(/\D/g, '')
    if (!code || !/^09\d{9}$/.test(p)) return setError('کد تیکت (مثل TK-7KQ2M9) و شمارهٔ موبایل معتبر را وارد کنید.')
    setBusy(true)
    try {
      const { ok, status, data } = await post('/api/support/lookup', { code, phone: p })
      if (!ok) return setError(status === 429 ? 'تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره امتحان کنید.' : 'تیکتی با این مشخصات پیدا نشد.')
      const s: Saved = { id: String(data.id), code: String(data.code), auth: { code, phone: p } }
      write(s)
      openThread(s, 'thread')
    } catch {
      setError('ارتباط با سرور برقرار نشد.')
    } finally {
      setBusy(false)
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!body || !saved || busy) return
    setBusy(true)
    setError('')
    if (await sync(saved, body)) setDraft('')
    setBusy(false)
  }

  const onlineAgents = useMemo(() => (agents ?? []).filter((a) => a.state === 'online'), [agents])
  const hasOnline = online > 0 || onlineAgents.length > 0
  const closed = ticket?.status === 'closed'

  // روی پنل مدیریت نمایش داده نمی‌شود
  if (pathname?.startsWith('/admin')) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'بستن پشتیبانی' : 'پشتیبانی آنلاین'}
        className={cn(
          'fixed start-4 z-40 flex min-h-12 items-center gap-2 rounded-full bg-cocoa px-4 py-3 text-sm font-bold text-cream shadow-xl transition-transform active:scale-95',
          pathname === '/studio' && CUSTOM_CAKE_ENABLED ? 'bottom-24' : 'bottom-[max(1rem,env(safe-area-inset-bottom))]',
          // با کیبورد باز، دکمهٔ شناور زیر/روی کادر چت نماند
          kb.inset > 0 && open && 'hidden',
        )}
      >
        {open ? <X className="size-5" aria-hidden /> : <Headset className="size-5" aria-hidden />}
        <span className="hidden sm:inline">{open ? 'بستن' : 'پشتیبانی'}</span>
        {!open && <span aria-hidden className={cn('absolute -end-0.5 -top-0.5 size-3.5 rounded-full border-2 border-cream', hasOnline ? 'bg-green-500' : 'bg-zinc-300')} />}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="پشتیبانی شایسته"
          style={kb.height ? { bottom: kb.inset + 8, maxHeight: kb.height - 16 } : undefined}
          className="fixed inset-x-3 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4rem)] z-40 flex max-h-[min(36rem,calc(100dvh-7rem))] flex-col overflow-hidden rounded-3xl border-2 border-border bg-cream shadow-2xl sm:inset-x-auto sm:start-4 sm:w-[24rem]"
        >
          <header className="flex items-center gap-2 bg-cocoa px-4 py-3 text-cream">
            {view !== 'home' && (
              <button type="button" onClick={() => { setView('home'); setError('') }} aria-label="بازگشت" className="flex size-10 items-center justify-center rounded-full hover:bg-white/10">
                <ArrowRight className="size-5" aria-hidden />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">
                {view === 'chat' ? 'گفتگوی زنده' : view === 'new' ? 'ثبت تیکت' : view === 'lookup' ? 'پیگیری تیکت' : view === 'thread' ? `تیکت ${ticket?.code ?? saved?.code ?? ''}` : 'پشتیبانی شایسته'}
              </p>
              <p className="flex items-center gap-1.5 text-[11px] text-cream/80">
                <Dot state={hasOnline ? 'online' : 'offline'} />
                {hasOnline ? `${toFa(Math.max(online, onlineAgents.length))} کارشناس آنلاین` : 'کارشناس آنلاین نداریم'}
              </p>
            </div>
          </header>

          {view === 'home' && (
            <div className="flex flex-col gap-3 overflow-y-auto p-4">
              <div>
                <p className="mb-2 text-xs font-bold text-muted-foreground">کارشناسان پشتیبانی</p>
                {agents === null ? (
                  <CakeLoader size="sm" label="" />
                ) : agents.length === 0 ? (
                  <p className="rounded-2xl bg-white p-3 text-xs text-muted-foreground">هنوز کارشناسی معرفی نشده است؛ می‌توانید تیکت ثبت کنید.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {agents.map((a, i) => (
                      <li key={i} className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-sm">
                        <Avatar a={a} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{a.name}</p>
                          {a.title && <p className="truncate text-[11px] text-muted-foreground">{a.title}</p>}
                        </div>
                        <span className="flex items-center gap-1.5 text-[11px] font-medium"><Dot state={a.state} />{a.state === 'online' ? 'آنلاین' : a.state === 'away' ? 'مشغول' : 'آفلاین'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {saved && (
                <button type="button" onClick={() => openThread(saved, 'thread')} className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-cocoa/40 bg-butter/30 p-3 text-start">
                  <MessageCircle className="size-5 shrink-0" aria-hidden />
                  <span className="text-sm font-bold">ادامهٔ گفتگوی قبلی <bdi dir="ltr" className="text-xs font-normal text-muted-foreground">{saved.code}</bdi></span>
                </button>
              )}

              <div className="grid gap-2">
                <button
                  type="button"
                  disabled={!hasOnline}
                  onClick={() => { setError(''); setView('new'); setText(''); setChatIntent(true) }}
                  className="flex items-center gap-3 rounded-2xl bg-cocoa p-3 text-start text-cream disabled:opacity-50"
                >
                  <MessageCircle className="size-5 shrink-0" aria-hidden />
                  <span><span className="block text-sm font-bold">گفتگوی زنده</span><span className="text-[11px] text-cream/80">{hasOnline ? 'پاسخ در چند دقیقه' : 'در حال حاضر کارشناس آنلاین نیست'}</span></span>
                </button>
                <button type="button" onClick={() => { setError(''); setView('new'); setChatIntent(false) }} className="flex items-center gap-3 rounded-2xl bg-white p-3 text-start shadow-sm">
                  <Ticket className="size-5 shrink-0" aria-hidden />
                  <span><span className="block text-sm font-bold">ثبت تیکت</span><span className="text-[11px] text-muted-foreground">پاسخ را با کد تیکت پیگیری کنید</span></span>
                </button>
                <button type="button" onClick={() => { setError(''); setView('lookup') }} className="flex items-center gap-3 rounded-2xl bg-white p-3 text-start shadow-sm">
                  <Search className="size-5 shrink-0" aria-hidden />
                  <span><span className="block text-sm font-bold">پیگیری تیکت</span><span className="text-[11px] text-muted-foreground">کد تیکت + شمارهٔ موبایل</span></span>
                </button>
              </div>
              {error && <p role="alert" className="text-xs font-bold text-destructive">{error}</p>}
            </div>
          )}

          {view === 'new' && (
            <form
              className="flex flex-col gap-2.5 overflow-y-auto overscroll-contain p-4"
              onSubmit={(e) => {
                e.preventDefault()
                void submitNew(chatIntent ? 'chat' : 'ticket')
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <input className={inputCls} placeholder="نام" aria-label="نام" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required />
                <input className={cn(inputCls, 'text-left')} dir="ltr" inputMode="numeric" placeholder="09xxxxxxxxx" aria-label="شمارهٔ موبایل" value={phone} maxLength={14} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <select className={inputCls} aria-label="موضوع" value={category} onChange={(e) => setCategory(e.target.value)}>
                {TICKET_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              {!chatIntent && <input className={inputCls} placeholder="عنوان (اختیاری)" aria-label="عنوان" value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} />}
              {(category === 'order' || category === 'delivery' || category === 'payment') && (
                <input className={cn(inputCls, 'text-left')} dir="ltr" placeholder="کد پیگیری سفارش (اختیاری) SH-XXXX-XXXX" aria-label="کد پیگیری سفارش" value={orderCode} maxLength={14} onChange={(e) => setOrderCode(e.target.value)} />
              )}
              <textarea className={cn(inputCls, 'min-h-24 resize-y')} placeholder={chatIntent ? 'سؤال خود را بنویسید…' : 'پیام شما…'} aria-label="پیام" value={text} maxLength={MESSAGE_MAX} onChange={(e) => setText(e.target.value)} required />
              <p className="text-end text-[11px] text-muted-foreground">{toFa(Array.from(text).length)}/{toFa(MESSAGE_MAX)}</p>
              {error && <p role="alert" className="text-xs font-bold text-destructive">{error}</p>}
              <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream disabled:opacity-60">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} {chatIntent ? 'شروع گفتگو' : 'ثبت تیکت'}
              </button>
            </form>
          )}

          {view === 'lookup' && (
            <form className="flex flex-col gap-2.5 p-4" onSubmit={(e) => { e.preventDefault(); void submitLookup() }}>
              <input className={cn(inputCls, 'text-left')} dir="ltr" placeholder="TK-XXXXXX" aria-label="کد تیکت" value={lkCode} maxLength={12} onChange={(e) => setLkCode(e.target.value)} />
              <input className={cn(inputCls, 'text-left')} dir="ltr" inputMode="numeric" placeholder="09xxxxxxxxx" aria-label="شمارهٔ موبایل" value={lkPhone} maxLength={14} onChange={(e) => setLkPhone(e.target.value)} />
              {error && <p role="alert" className="text-xs font-bold text-destructive">{error}</p>}
              <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream disabled:opacity-60">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />} پیگیری
              </button>
            </form>
          )}

          {(view === 'chat' || view === 'thread') && (
            <>
              {view === 'thread' && ticket && (
                <p className="flex items-center justify-between gap-2 border-b border-border bg-white px-4 py-2 text-xs">
                  <span className="truncate font-bold">{ticket.subject}</span>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 font-bold', ticket.status === 'answered' ? 'bg-mint/60' : ticket.status === 'closed' ? 'bg-muted' : 'bg-butter')}>{TICKET_STATUS_LABEL[ticket.status]}</span>
                </p>
              )}
              <div ref={listRef} className="flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto bg-secondary/40 p-4" aria-live="polite">
                {messages.length === 0 ? <CakeLoader size="sm" label="" /> : messages.map((m) => <Bubble key={m.id} m={m} />)}
                {view === 'chat' && !hasOnline && messages.length > 0 && (
                  <p className="mx-auto max-w-[90%] rounded-2xl bg-butter/50 p-2 text-center text-[11px]">کارشناسان آفلاین شدند؛ پیام شما ثبت شده و در اولین فرصت پاسخ داده می‌شود. کد تیکت: <bdi dir="ltr">{saved?.code}</bdi></p>
                )}
              </div>
              {error && <p role="alert" className="px-4 pt-2 text-xs font-bold text-destructive">{error}</p>}
              <form className="flex items-end gap-2 border-t border-border bg-white p-3" onSubmit={(e) => { e.preventDefault(); void send() }}>
                <textarea
                  rows={1}
                  value={draft}
                  maxLength={MESSAGE_MAX}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
                  placeholder={closed ? 'گفتگو بسته شده؛ پیام جدید آن را باز می‌کند' : 'پیام…'}
                  aria-label="پیام"
                  className={cn(inputCls, 'max-h-28 min-h-10 resize-none')}
                />
                <button type="submit" disabled={busy || !draft.trim()} aria-label="ارسال" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cocoa text-cream disabled:opacity-50">
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4 rtl:-scale-x-100" aria-hidden />}
                </button>
              </form>
              {ticket?.status === 'answered' && view === 'thread' && <p className="flex items-center justify-center gap-1 bg-mint/30 py-1.5 text-[11px] font-bold"><CheckCircle2 className="size-3.5" aria-hidden />پشتیبانی پاسخ داده است</p>}
            </>
          )}
        </section>
      )}
    </>
  )

}
