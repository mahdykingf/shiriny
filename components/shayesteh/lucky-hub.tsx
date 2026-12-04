'use client'

import { lockScroll } from '@/lib/scroll-lock'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Copy, Gift, Loader2, LogIn, PartyPopper, Share2, Ticket, Trophy, Users, Volume2, VolumeX, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { REVEAL_SECONDS_DEFAULT, maskPhone, type LotteryPublic, type WheelPublic, type WheelSpinResult } from '@/lib/lucky'
import { persianDate, toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import { playSfx } from '@/lib/sfx'

const SFX_KEY = 'shayesteh-sfx'
function soundOn() {
  try {
    return localStorage.getItem(SFX_KEY) !== 'off'
  } catch {
    return true
  }
}

/** کلید صدا؛ مشترک با استودیوی کیک */
function SoundToggle() {
  const [on, setOn] = useState(true)
  useEffect(() => setOn(soundOn()), [])
  return (
    <button
      type="button"
      onClick={() => {
        const nv = !on
        setOn(nv)
        try {
          localStorage.setItem(SFX_KEY, nv ? 'on' : 'off')
        } catch {
          /* ignore */
        }
        if (nv) playSfx('on', 2)
      }}
      className="flex size-9 items-center justify-center rounded-full bg-muted text-cocoa hover:bg-butter"
      aria-label={on ? 'خاموش‌کردن صدا' : 'روشن‌کردن صدا'}
      aria-pressed={on}
    >
      {on ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
    </button>
  )
}

/* ───────── کمکی‌ها ───────── */
const WHEEL_KEY = 'shayesteh-wheel-v1'
const ENTERED_KEY = 'shayesteh-lottery-entered-v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* حالت خصوصی یا حافظهٔ پر */
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(data.error ?? 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.')
  return data as T
}

/** نظرسنجی زنده: فقط وقتی تب دیده می‌شود؛ بازهٔ بعدی را خود تابع تعیین می‌کند */
function usePolling(run: () => Promise<number>) {
  const runRef = useRef(run)
  runRef.current = run
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const tick = async () => {
      let next = 5000
      if (document.visibilityState === 'visible') {
        try {
          next = await runRef.current()
        } catch {
          next = 8000
        }
      }
      if (!stopped) timer = setTimeout(tick, next)
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      void tick()
    }
    void tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
}

const CONFETTI = ['#ff4f8b', '#ffc21a', '#2fc4a0', '#9b6bff', '#4f8bff', '#ff8a2b']
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: ((i * 37) % 100) + '%',
        color: CONFETTI[i % CONFETTI.length],
        cx: ((i % 7) - 3) * 22 + 'px',
        cr: 180 + ((i * 53) % 540) + 'deg',
        cd: 1.8 + ((i * 7) % 10) / 10 + 's',
        cdl: ((i * 13) % 50) / 100 + 's',
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span key={i} className="confetti-piece" style={{ left: p.left, background: p.color, ['--cx' as string]: p.cx, ['--cr' as string]: p.cr, ['--cd' as string]: p.cd, ['--cdl' as string]: p.cdl }} />
      ))}
    </div>
  )
}

function LoginPrompt({ text }: { text: string }) {
  return (
    <Link href="/login" className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa px-6 py-3.5 font-bold text-cream">
      <LogIn className="size-5" aria-hidden /> {text}
    </Link>
  )
}

/* ───────── قرعه‌کشی زنده ───────── */
function Steps({ step }: { step: 1 | 2 | 3 }) {
  const items = ['ثبت‌نام', 'قرعه‌کشی', 'اعلام برنده']
  return (
    <ol className="flex items-center gap-2" aria-label="مراحل قرعه‌کشی">
      {items.map((t, i) => {
        const n = i + 1
        const done = n < step
        const cur = n === step
        return (
          <li key={t} className="flex flex-1 items-center gap-2 last:flex-none" aria-current={cur ? 'step' : undefined}>
            <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors', done ? 'bg-mint' : cur ? 'bg-cocoa text-cream' : 'bg-muted text-muted-foreground')}>
              {done ? <Check className="size-4" aria-hidden /> : toFa(n)}
            </span>
            <span className={cn('whitespace-nowrap text-xs', cur ? 'font-bold' : 'text-muted-foreground')}>{t}</span>
            {n < 3 && <span className={cn('h-px min-w-3 flex-1', done ? 'bg-cocoa/40' : 'bg-border')} aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}

/** اسلات اسمی: سه ردیف؛ ردیف وسط درشت و روشن است و با هر تیک می‌افتد */
function SlotReel({ names, running }: { names: string[]; running: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!running || names.length === 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((x) => (x + 1 + Math.floor(Math.random() * 3)) % names.length), 85)
    return () => clearInterval(t)
  }, [running, names])
  const n = names.length
  const at = (k: number) => (n ? names[(((i + k) % n) + n) % n] : '…')
  return (
    <div className="relative overflow-hidden rounded-2xl bg-cocoa py-3 text-center text-cream" aria-hidden>
      <p className="truncate px-4 text-sm opacity-40 blur-[1px]">{at(-1)}</p>
      <p key={i} className={cn('my-1 truncate border-y border-butter/60 bg-white/10 px-4 py-3 font-display text-3xl md:text-4xl', running && 'reel-tick')}>
        {at(0)}
      </p>
      <p className="truncate px-4 text-sm opacity-40 blur-[1px]">{at(1)}</p>
    </div>
  )
}

function CountdownRing({ left, total }: { left: number; total: number }) {
  const r = 44
  const C = 2 * Math.PI * r
  const frac = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0
  return (
    <div className="relative mx-auto size-28" role="timer" aria-label={`${toFa(left)} ثانیه تا اعلام برنده`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e9d8c4" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#3a2115" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} className="ring-progress" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-4xl">{toFa(left)}</span>
    </div>
  )
}

const AVATAR_BG = ['bg-candy', 'bg-butter', 'bg-mint', 'bg-peach']
function Avatars({ names, total }: { names: string[]; total: number }) {
  const shown = names.slice(0, 6)
  return (
    <div className="flex items-center" aria-hidden>
      {shown.map((nm, i) => (
        <span key={`${nm}-${i}`} className={cn('-ms-2 flex size-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold first:ms-0', AVATAR_BG[i % AVATAR_BG.length])}>
          {Array.from(nm)[0] ?? '؟'}
        </span>
      ))}
      {total > shown.length && <span className="ms-2 text-xs font-bold text-muted-foreground">+{toFa(total - shown.length)}</span>}
    </div>
  )
}

function LiveLottery() {
  const { user, hydrated } = useStore()
  const [data, setData] = useState<LotteryPublic | null>(null)
  const [now, setNow] = useState(0)
  const offset = useRef(0)
  const [entered, setEntered] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const celebrated = useRef('')

  useEffect(() => setEntered(readJson<string[]>(ENTERED_KEY, [])), [])

  usePolling(async () => {
    const res = await fetch('/api/lottery', { cache: 'no-store' })
    if (!res.ok) throw new Error('lottery')
    const json = (await res.json()) as LotteryPublic
    offset.current = Date.parse(json.serverNow) - Date.now()
    setData(json)
    const reveal = json.draw?.revealAt ? Date.parse(json.draw.revealAt) : 0
    const serverNow = Date.now() + offset.current
    // نزدیک یا بعد از زمان افشا: نظرسنجی سریع تا برنده بی‌درنگ برسد
    if (json.draw?.status === 'drawn' && reveal && serverNow < reveal + 4000 && !json.draw.winner) return 800
    if (json.draw?.status === 'drawn' && reveal && serverNow < reveal) return 1500
    return json.draw ? 4000 : 8000
  })

  // ساعت محلی منطبق با سرور فقط وقتی لازم است (در حال قرعه‌کشی) هر ۱۰۰ms
  const draw = data?.draw ?? null
  const revealMs = draw?.revealAt ? Date.parse(draw.revealAt) : 0
  const rolling = Boolean(draw && draw.status === 'drawn' && revealMs && !draw.winner)
  useEffect(() => {
    setNow(Date.now() + offset.current)
    if (!rolling) return
    const t = setInterval(() => setNow(Date.now() + offset.current), 100)
    return () => clearInterval(t)
  }, [rolling, data])

  const secondsLeft = Math.max(0, Math.ceil((revealMs - now) / 1000))
  const drawnMs = draw?.drawnAt ? Date.parse(draw.drawnAt) : 0
  const totalSeconds = drawnMs && revealMs > drawnMs ? Math.round((revealMs - drawnMs) / 1000) : REVEAL_SECONDS_DEFAULT
  const alreadyIn = Boolean(draw && entered.includes(draw.id))
  const iWon = Boolean(draw?.winner && user && draw.winner.phone === maskPhone(user.phone))
  const step: 1 | 2 | 3 = draw?.winner ? 3 : rolling ? 2 : 1

  // صدای پیروزی فقط یک‌بار برای هر قرعه‌کشی
  const winnerKey = draw?.winner ? `${draw.id}:${draw.winner.phone}` : ''
  useEffect(() => {
    if (!winnerKey || celebrated.current === winnerKey) return
    celebrated.current = winnerKey
    if (soundOn()) playSfx('win')
    try {
      if (iWon) navigator.vibrate?.([80, 40, 120])
    } catch {
      /* ignore */
    }
  }, [winnerKey, iWon])

  const enter = useCallback(async () => {
    if (!draw || !user) return
    setBusy(true)
    setError('')
    try {
      await post('/api/lottery/enter', { drawId: draw.id, phone: user.phone })
      const next = [...new Set([...entered, draw.id])].slice(-30)
      setEntered(next)
      writeJson(ENTERED_KEY, next)
      setData((d) => (d?.draw ? { ...d, draw: { ...d.draw, entries: d.draw.entries + 1 } } : d))
      if (soundOn()) playSfx('on', 4)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ثبت شرکت انجام نشد.')
    } finally {
      setBusy(false)
    }
  }, [draw, user, entered])

  return (
    <section className="relative flex flex-col gap-5 overflow-hidden rounded-[2rem] bg-white p-6 soft-shadow md:p-8" aria-labelledby="lottery-title">
      {draw?.winner && <Confetti key={winnerKey} />}
      <header className="flex items-center justify-between gap-3">
        <h2 id="lottery-title" className="flex items-center gap-2 font-display text-3xl">
          <Ticket className="size-7" aria-hidden /> قرعه‌کشی زنده
        </h2>
        {draw && draw.status === 'open' && !rolling && !draw.winner && (
          <span className="flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-bold">
            <span className="live-dot size-2 rounded-full bg-emerald-600" aria-hidden /> ثبت‌نام باز است
          </span>
        )}
        {rolling && (
          <span className="flex items-center gap-1.5 rounded-full bg-candy px-3 py-1 text-xs font-bold">
            <span className="live-dot size-2 rounded-full bg-rose-600" aria-hidden /> پخش زنده
          </span>
        )}
      </header>

      {!data ? (
        <div className="flex h-40 items-center justify-center" aria-busy>
          <Loader2 className="size-7 animate-spin" aria-label="در حال بارگذاری" />
        </div>
      ) : !draw ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-8 text-center">
          <Ticket className="size-10 text-muted-foreground" aria-hidden />
          <p className="leading-8 text-muted-foreground">فعلاً قرعه‌کشی‌ای در جریان نیست. همین‌جا بمانید یا بعداً سر بزنید؛ قرعه‌کشی بعدی به‌صورت زنده برگزار می‌شود و همین صفحه خودکار به‌روز می‌شود.</p>
        </div>
      ) : (
        <>
          <Steps step={step} />

          <div className="rounded-2xl bg-gradient-to-br from-butter/70 to-candy/40 p-4">
            <p className="text-lg font-bold">{draw.title}</p>
            <p className="mt-1 flex items-center gap-2 text-sm">
              <Gift className="size-4 shrink-0" aria-hidden /> جایزه: <strong>{draw.prize}</strong>
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Avatars names={draw.sample} total={draw.entries} />
              <p className="flex items-center gap-1.5 text-sm font-bold">
                <Users className="size-4 shrink-0" aria-hidden /> {toFa(draw.entries)} شرکت‌کننده
              </p>
            </div>
          </div>

          {draw.status === 'open' && !rolling && !draw.winner && (
            <>
              {!hydrated ? null : !user ? (
                <LoginPrompt text="ورود / ثبت‌نام برای شرکت" />
              ) : alreadyIn ? (
                <div className="fade-up flex flex-col items-center gap-1 rounded-2xl bg-mint py-4 text-center" role="status">
                  <p className="flex items-center gap-2 font-bold"><Check className="size-5" aria-hidden /> شما در این قرعه‌کشی شرکت کرده‌اید</p>
                  <p className="text-xs text-foreground/70">همین صفحه را باز نگه دارید؛ برنده به‌صورت زنده اعلام می‌شود.</p>
                </div>
              ) : (
                <button type="button" onClick={() => void enter()} disabled={busy} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-3.5 text-lg font-bold text-cream disabled:opacity-70">
                  {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Ticket className="size-5" aria-hidden />} شرکت در قرعه‌کشی
                </button>
              )}
              {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
            </>
          )}

          {rolling && (
            <div className="fade-up flex flex-col gap-4" role="status" aria-live="polite">
              <CountdownRing left={secondsLeft} total={totalSeconds} />
              <SlotReel names={draw.sample} running />
              <p className="text-center text-sm font-bold">قرعه‌کشی در جریان است؛ برنده تا لحظاتی دیگر اعلام می‌شود…</p>
            </div>
          )}

          {draw.winner && (
            <div className={cn('pop-in relative flex flex-col items-center gap-2 rounded-2xl bg-gradient-to-b from-butter to-[#ffe9a8] p-6 text-center', iWon && 'winner-glow')} role="status">
              <span className="flex size-16 items-center justify-center rounded-full bg-white shadow-md">
                <Trophy className="size-9 text-[#b9822a]" aria-hidden />
              </span>
              <p className="text-sm text-foreground/70">برندهٔ {draw.prize}</p>
              <p className="font-display text-4xl">{draw.winner.name}</p>
              <p className="text-sm" dir="ltr">{draw.winner.phone}</p>
              {iWon ? (
                <p className="mt-1 flex items-center gap-2 rounded-full bg-cocoa px-4 py-1.5 text-sm font-bold text-cream">
                  <PartyPopper className="size-4" aria-hidden /> تبریک! برندهٔ شما هستید؛ برای دریافت جایزه با شما تماس می‌گیریم.
                </p>
              ) : alreadyIn ? (
                <p className="mt-1 text-sm text-foreground/70">این بار شانس با شما نبود؛ در قرعه‌کشی بعدی دوباره شرکت کنید.</p>
              ) : null}
            </div>
          )}
        </>
      )}

      {data && data.history.length > 0 && (
        <details className="rounded-2xl bg-muted/60 p-3 text-sm">
          <summary className="cursor-pointer font-bold">برندگان قبلی</summary>
          <ul className="mt-2 space-y-1.5">
            {data.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <span>{h.title} — <span className="text-muted-foreground">{h.prize}</span></span>
                <span className="font-bold">{h.winner}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/* ───────── گردونه شانس ───────── */
type SavedWheel = { campaign: string; phone: string; label: string; code?: string; expiresAt?: string }

/** مدت چرخش (میلی‌ثانیه): کاربرِ «کاهش حرکت» هم چرخش را می‌بیند ولی کوتاه‌تر و با دور کمتر */
const SPIN_MS = 6400
const SPIN_MS_REDUCED = 2200

/** عنوان بلند را برای نوشتن روی برش گردونه در حداکثر دو خط می‌شکند */
function splitLabel(label: string, max: number): string[] {
  if (label.length <= max) return [label]
  let a = ''
  let b = ''
  for (const w of label.split(' ')) {
    if (!b && (a ? `${a} ${w}` : w).length <= max) a = a ? `${a} ${w}` : w
    else b = b ? `${b} ${w}` : w
  }
  if (!a) return [label.slice(0, max - 1) + '…']
  if (!b) return [a]
  return [a, b.length > max ? b.slice(0, max - 1) + '…' : b]
}

function WheelSvg({
  prizes,
  rotation,
  spinning,
  durationMs,
  win,
  svgRef,
  pointerRef,
  hub,
}: {
  prizes: WheelPublic['prizes']
  rotation: number
  spinning: boolean
  durationMs: number
  win: number | null
  svgRef: React.RefObject<SVGSVGElement | null>
  pointerRef: React.RefObject<SVGSVGElement | null>
  hub: React.ReactNode
}) {
  const n = prizes.length
  const seg = 360 / n
  const c = 180
  const r = 156
  const at = (deg: number, rad: number) => ({ x: +(c + rad * Math.sin((deg * Math.PI) / 180)).toFixed(2), y: +(c - rad * Math.cos((deg * Math.PI) / 180)).toFixed(2) })
  const bulbs = 28
  const maxChars = n > 8 ? 9 : 12
  const fs = n > 9 ? 11 : n > 6 ? 12.5 : 14
  return (
    <div className={cn('relative mx-auto aspect-square w-full max-w-[26rem]', spinning && 'wheel-fast')} dir="ltr">
      <div aria-hidden className="absolute inset-x-[8%] -bottom-3 h-7 rounded-[50%] bg-cocoa/30 blur-md" />
      {/* نشانگر ثابت؛ با عبور هر میخ ضربه می‌خورد */}
      <svg ref={pointerRef} viewBox="0 0 40 50" className="absolute start-1/2 -top-2 z-20 w-11 -translate-x-1/2 drop-shadow-lg" style={{ transformOrigin: '50% 22%' }} aria-hidden>
        <defs>
          <linearGradient id="ptr-g" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5a3422" />
            <stop offset="1" stopColor="#2b160c" />
          </linearGradient>
        </defs>
        <path d="M20 48 L3 10 A18.5 18.5 0 0 1 37 10 Z" fill="url(#ptr-g)" stroke="#f6c36b" strokeWidth="2" />
        <circle cx="20" cy="15" r="5.5" fill="#fbf4e8" />
        <circle cx="20" cy="15" r="2.2" fill="#e7a860" />
      </svg>
      <svg
        ref={svgRef}
        viewBox="0 0 360 360"
        className={cn('size-full', spinning && 'wheel-spin', !spinning && win === null && 'wheel-idle')}
        role="img"
        aria-label={`گردونه شانس با ${toFa(n)} جایزه`}
        style={{
          transform: `rotate(${rotation}deg)`,
          // شروع سریع و کند شدن تدریجی؛ مثل چرخی که اصطکاک دارد
          transition: spinning ? `transform ${durationMs}ms cubic-bezier(0.1, 0.62, 0.08, 1)` : 'none',
          willChange: 'transform',
          ['--wheel-ms' as string]: `${durationMs}ms`,
        }}
      >
        <defs>
          <radialGradient id="wheel-depth" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="45%" stopColor="#fff" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.16" />
          </radialGradient>
          <linearGradient id="rim-g" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#7a4a2e" />
            <stop offset="0.5" stopColor="#3a2115" />
            <stop offset="1" stopColor="#6a3f29" />
          </linearGradient>
        </defs>
        {/* لبهٔ شکلاتی + لامپ‌های چشمک‌زن */}
        <circle cx={c} cy={c} r={r + 22} fill="url(#rim-g)" />
        <circle cx={c} cy={c} r={r + 22} fill="none" stroke="#f6c36b" strokeWidth="2" opacity="0.7" />
        {Array.from({ length: bulbs }, (_, i) => {
          const p = at((i * 360) / bulbs, r + 11)
          return <circle key={i} cx={p.x} cy={p.y} r="3.4" fill={i % 2 ? '#ffe9a8' : '#f6c36b'} className={cn('wheel-bulb', i % 2 ? 'b' : '')} />
        })}
        {prizes.map((p, i) => {
          const a0 = i * seg
          const a1 = (i + 1) * seg
          const mid = (i + 0.5) * seg
          const s0 = at(a0, r)
          const s1 = at(a1, r)
          const d = `M${c},${c} L${s0.x},${s0.y} A${r},${r} 0 ${seg > 180 ? 1 : 0} 1 ${s1.x},${s1.y} Z`
          const lines = splitLabel(p.label, maxChars)
          const lp = at(mid, r * 0.64)
          return (
            <g key={p.id}>
              <path d={d} fill={p.color} stroke="#fbf4e8" strokeWidth="2.5" />
              <path d={d} fill="url(#wheel-depth)" pointerEvents="none" />
              <text x={lp.x} y={lp.y} transform={`rotate(${mid} ${lp.x} ${lp.y})`} textAnchor="middle" fontSize={fs} fontWeight="800" fill="#3a2115" style={{ fontFamily: "'Vazirmatn', Tahoma, sans-serif" }}>
                {lines.map((ln, k) => (
                  <tspan key={k} x={lp.x} dy={k === 0 ? (lines.length > 1 ? '-0.2em' : '0.35em') : '1.25em'}>
                    {ln}
                  </tspan>
                ))}
              </text>
              {win === i && <path d={d} fill="#fff" fillOpacity="0.4" stroke="#fff" strokeWidth="4" className="animate-pulse" />}
            </g>
          )
        })}
        {prizes.map((p, i) => {
          const pg = at(i * seg, r)
          return <circle key={`peg-${p.id}`} cx={pg.x} cy={pg.y} r="5" fill="#fbf4e8" stroke="#3a2115" strokeWidth="2" />
        })}
        <circle cx={c} cy={c} r="34" fill="#3a2115" stroke="#f6c36b" strokeWidth="3" />
      </svg>
      {/* دکمهٔ مرکزی (نمی‌چرخد) */}
      <div className="absolute start-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">{hub}</div>
    </div>
  )
}

function WinDialog({ result, onClose }: { result: SavedWheel; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => lockScroll(), [])
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  const copy = () => void navigator.clipboard?.writeText(result.code ?? '').then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })
  const share = () => {
    const text = `من در گردونه شانس شیرینی‌پزی شایسته برندهٔ «${result.label}» شدم!`
    if (typeof navigator.share === 'function') void navigator.share({ title: 'گردونه شانس شایسته', text, url: location.href }).catch(() => undefined)
    else void navigator.clipboard?.writeText(`${text} ${location.href}`)
  }
  const won = Boolean(result.code)
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="win-title" className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/55 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="pop-in relative my-auto w-full max-w-sm overflow-hidden rounded-[2rem] bg-cream p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {won && <Confetti />}
        <button ref={closeRef} type="button" onClick={onClose} className="absolute end-3 top-3 z-10 flex size-11 items-center justify-center rounded-full bg-white" aria-label="بستن">
          <X className="size-5" aria-hidden />
        </button>
        <span className={cn('mx-auto flex size-20 items-center justify-center rounded-full', won ? 'winner-glow bg-butter' : 'bg-muted')}>
          {won ? <PartyPopper className="size-10 text-[#b9822a]" aria-hidden /> : <Gift className="size-10 text-muted-foreground" aria-hidden />}
        </span>
        <h3 id="win-title" className="mt-4 font-display text-3xl">{won ? 'تبریک! برنده شدید' : 'این بار پوچ بود'}</h3>
        <p className="mt-1 font-bold">{result.label}</p>
        {won ? (
          <>
            <button type="button" onClick={copy} className="mx-auto mt-4 flex items-center gap-2 rounded-2xl border-2 border-dashed border-cocoa/40 bg-white px-5 py-3 font-display text-2xl tracking-widest" dir="ltr" aria-label={`کپی کد تخفیف ${result.code}`}>
              {result.code} {copied ? <Check className="size-5 text-emerald-600" aria-hidden /> : <Copy className="size-5 text-muted-foreground" aria-hidden />}
            </button>
            <p className="mt-2 text-xs leading-6 text-foreground/70" aria-live="polite">
              {copied ? 'کد کپی شد.' : 'این کد را در مرحلهٔ تسویه وارد کنید.'} فقط برای شمارهٔ شما و یک‌بار مصرف است{result.expiresAt ? ` و تا ${persianDate(result.expiresAt, { day: 'numeric', month: 'long' })} اعتبار دارد` : ''}.
            </p>
            <div className="mt-4 flex gap-2">
              <Link href="/#shop" className="btn-3d flex-1 rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream" onClick={onClose}>رفتن به فروشگاه</Link>
              <button type="button" onClick={share} className="flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-bold" aria-label="اشتراک‌گذاری">
                <Share2 className="size-4" aria-hidden />
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-7 text-foreground/70">ناراحت نباشید؛ در دورهٔ بعدی گردونه دوباره شانس خود را امتحان کنید. تا آن موقع می‌توانید در قرعه‌کشی زنده شرکت کنید.</p>
            <button type="button" onClick={onClose} className="btn-3d mt-4 w-full rounded-full bg-cocoa py-2.5 text-sm font-bold text-cream">متوجه شدم</button>
          </>
        )}
      </div>
    </div>
  )
}

function LuckyWheel() {
  const { user, hydrated } = useStore()
  const [wheel, setWheel] = useState<WheelPublic | null>(null)
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<SavedWheel | null>(null)
  const [spun, setSpun] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [win, setWin] = useState<number | null>(null)
  const [showWin, setShowWin] = useState(false)
  const [durationMs, setDurationMs] = useState(SPIN_MS)
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const svgRef = useRef<SVGSVGElement>(null)
  const pointerRef = useRef<SVGSVGElement>(null)
  const closeWin = useCallback(() => setShowWin(false), [])

  // هنگام چرخش، عبور هر میخ از زیر نشانگر را از روی زاویهٔ واقعی چرخ تشخیص می‌دهیم: نشانگر ضربه می‌خورد، صدای تیک پخش می‌شود و گوشی کمی می‌لرزد
  useEffect(() => {
    if (!spinning || !wheel) return
    const n = wheel.prizes.length
    const seg = 360 / n
    let raf = 0
    let last = -1
    let ticks = 0
    const sound = soundOn()
    const loop = () => {
      const el = svgRef.current
      if (el) {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
        const ang = (((Math.atan2(m.b, m.a) * 180) / Math.PI) + 360) % 360
        const idx = Math.floor(((360 - ang) % 360) / seg)
        if (idx !== last) {
          if (last !== -1) {
            pointerRef.current?.animate([{ transform: 'rotate(-26deg)' }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-out' })
            if (sound && ticks++ % 2 === 0) playSfx('on', idx % 6)
            try {
              navigator.vibrate?.(6)
            } catch {
              /* ignore */
            }
          }
          last = idx
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [spinning, wheel])

  usePolling(async () => {
    const res = await fetch('/api/wheel', { cache: 'no-store' })
    if (!res.ok) throw new Error('wheel')
    setWheel((await res.json()) as WheelPublic)
    return 8000
  })
  useEffect(() => () => clearTimeout(pending.current), [])

  // وضعیت من: قبلاً در این دوره چرخانده‌ام؟ (نتیجهٔ ذخیره‌شده در مرورگر، در صورت وجود، نمایش داده می‌شود)
  const campaign = wheel?.campaign
  const phone = user?.phone
  useEffect(() => {
    if (!campaign || !phone) {
      setSpun(false)
      setResult(null)
      return
    }
    const saved = readJson<SavedWheel | null>(WHEEL_KEY, null)
    if (saved && saved.campaign === campaign && saved.phone === phone) setResult(saved)
    else setResult(null)
    let alive = true
    post<{ spun: boolean; label: string | null }>('/api/wheel/spin', { phone, check: true })
      .then((s) => alive && setSpun(s.spun))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [campaign, phone])

  const spin = useCallback(async () => {
    if (!wheel || !user || spinning) return
    setError('')
    setWin(null)
    setShowWin(false)
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = reduced ? SPIN_MS_REDUCED : SPIN_MS
    setDurationMs(ms)
    setSpinning(true)
    if (soundOn()) playSfx('on', 0)
    try {
      const r = await post<WheelSpinResult>('/api/wheel/spin', { phone: user.phone })
      const seg = 360 / wheel.prizes.length
      // چند دور کامل + توقف داخل بخش برنده (نه همیشه دقیقاً وسط آن؛ طبیعی‌تر است) با فاصله از مرزها
      const jitter = (Math.random() - 0.5) * seg * 0.6
      const turns = reduced ? 2 : 7
      setRotation((cur) => cur - (cur % 360) + 360 * turns + (360 - (r.index + 0.5) * seg + jitter))
      pending.current = setTimeout(() => {
        const saved: SavedWheel = { campaign: wheel.campaign, phone: user.phone, label: r.label, code: r.code, expiresAt: r.expiresAt }
        writeJson(WHEEL_KEY, saved)
        setResult(saved)
        setWin(r.index)
        setSpun(true)
        setSpinning(false)
        setShowWin(true)
        if (soundOn() && r.code) playSfx('win')
      }, ms + 150)
    } catch (e) {
      setSpinning(false)
      setError(e instanceof Error ? e.message : 'چرخاندن انجام نشد.')
    }
  }, [wheel, user, spinning])

  const canSpin = Boolean(user) && !spun && !result && !spinning

  const hub = !hydrated ? (
    <span className="flex size-20 items-center justify-center rounded-full bg-cocoa/80 sm:size-24" aria-hidden />
  ) : !user ? (
    <Link href="/login" className="flex size-20 flex-col items-center justify-center gap-0.5 rounded-full border-4 border-[#f6c36b] bg-cocoa text-center text-[11px] font-bold leading-tight text-cream shadow-lg sm:size-24 sm:text-xs">
      <LogIn className="size-5" aria-hidden /> ورود
    </Link>
  ) : (
    <button
      type="button"
      onClick={() => void spin()}
      disabled={!canSpin}
      className={cn('flex size-20 items-center justify-center rounded-full border-4 border-[#f6c36b] bg-cocoa font-display text-lg text-cream shadow-lg transition-transform active:scale-95 disabled:opacity-80 sm:size-24 sm:text-xl', canSpin && 'wheel-hub-idle')}
      aria-label={canSpin ? 'چرخاندن گردونه' : spinning ? 'در حال چرخش' : 'گردونه این دوره چرخانده شده'}
    >
      {spinning ? <Loader2 className="size-7 animate-spin" aria-hidden /> : canSpin ? 'بچرخان' : <Check className="size-7" aria-hidden />}
    </button>
  )

  return (
    <section className="flex flex-col gap-5 rounded-[2rem] bg-white p-6 soft-shadow md:p-8" aria-labelledby="wheel-title">
      <header className="flex items-center justify-between gap-3">
        <h2 id="wheel-title" className="flex items-center gap-2 font-display text-3xl">
          <Gift className="size-7" aria-hidden /> {wheel?.title ?? 'گردونه شانس'}
        </h2>
        <div className="flex items-center gap-2">
          {wheel && <span className="hidden text-xs text-muted-foreground sm:inline">{toFa(wheel.totalSpins)} چرخش</span>}
          <SoundToggle />
        </div>
      </header>

      {!wheel ? (
        <div className="flex h-40 items-center justify-center" aria-busy>
          <Loader2 className="size-7 animate-spin" aria-label="در حال بارگذاری" />
        </div>
      ) : !wheel.active ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-8 text-center">
          <Gift className="size-10 text-muted-foreground" aria-hidden />
          <p className="leading-8 text-muted-foreground">گردونه شانس فعلاً غیرفعال است. به‌زودی با جایزه‌های تازه برمی‌گردد.</p>
        </div>
      ) : (
        <>
          <ol className="grid grid-cols-3 gap-2 text-center text-[11px] leading-5 sm:text-xs" aria-label="راهنما">
            {['وارد شوید', 'گردونه را بچرخانید', 'کد را در تسویه بزنید'].map((t, i) => (
              <li key={t} className="rounded-2xl bg-muted/70 px-2 py-2">
                <span className="mb-1 mx-auto flex size-5 items-center justify-center rounded-full bg-cocoa text-[10px] font-bold text-cream">{toFa(i + 1)}</span>
                {t}
              </li>
            ))}
          </ol>

          <WheelSvg prizes={wheel.prizes} rotation={rotation} spinning={spinning} durationMs={durationMs} win={win} svgRef={svgRef} pointerRef={pointerRef} hub={hub} />

          {result && !spinning ? (
            <div className="fade-up rounded-2xl bg-butter p-4 text-center" role="status">
              {result.code ? (
                <>
                  <p className="font-bold">برندهٔ «{result.label}» شدید</p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(result.code ?? '').then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })}
                    className="mx-auto mt-2 flex items-center gap-2 rounded-2xl border-2 border-dashed border-cocoa/40 bg-white px-5 py-2.5 font-display text-2xl tracking-widest"
                    dir="ltr"
                    aria-label={`کپی کد تخفیف ${result.code}`}
                  >
                    {result.code} {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5 text-muted-foreground" aria-hidden />}
                  </button>
                  <p className="mt-2 text-xs leading-6">
                    این کد را در مرحلهٔ تسویه وارد کنید. فقط برای شمارهٔ شما و یک‌بار مصرف است{result.expiresAt ? ` و تا ${persianDate(result.expiresAt, { day: 'numeric', month: 'long' })} اعتبار دارد` : ''}.
                  </p>
                  <Link href="/#shop" className="mt-3 inline-block rounded-full bg-cocoa px-5 py-2 text-sm font-bold text-cream">رفتن به فروشگاه</Link>
                </>
              ) : (
                <p className="font-bold">{result.label}؛ دورهٔ بعد دوباره امتحان کنید.</p>
              )}
            </div>
          ) : !hydrated ? null : !user ? (
            <LoginPrompt text="ورود / ثبت‌نام برای چرخاندن" />
          ) : spun && !spinning ? (
            <p className="rounded-2xl bg-muted p-3 text-center text-sm leading-7">شما در این دوره گردونه را چرخانده‌اید. در دورهٔ بعدی دوباره شانس خود را امتحان کنید.</p>
          ) : (
            <button type="button" onClick={() => void spin()} disabled={spinning} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-3.5 text-lg font-bold text-cream disabled:opacity-70">
              {spinning && <Loader2 className="size-5 animate-spin" aria-hidden />} {spinning ? 'در حال چرخش…' : 'بچرخان!'}
            </button>
          )}
          {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}

          <div>
            <p className="mb-2 text-xs font-bold text-muted-foreground">جایزه‌های این دوره</p>
            <ul className="flex flex-wrap gap-1.5">
              {wheel.prizes.map((p, i) => (
                <li key={p.id} className={cn('flex items-center gap-1.5 rounded-full bg-muted/70 px-2.5 py-1 text-xs transition-colors', win === i && 'bg-butter font-bold ring-2 ring-cocoa/40')}>
                  <span className="size-3 rounded-full border border-black/10" style={{ background: p.color }} aria-hidden /> {p.label}
                </li>
              ))}
            </ul>
          </div>

          {wheel.recent.length > 0 && (
            <div className="rounded-2xl bg-muted/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                <span className="live-dot size-2 rounded-full bg-rose-500" aria-hidden /> برندگان زنده
              </p>
              <ul className="space-y-1.5 text-sm" aria-live="polite">
                {wheel.recent.slice(0, 6).map((r, i) => (
                  <li key={`${r.at}-${i}`} className={cn('flex items-center justify-between gap-2', i === 0 && 'fade-up')}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', AVATAR_BG[i % AVATAR_BG.length])} aria-hidden>{Array.from(r.name)[0] ?? '؟'}</span>
                      <span className="truncate">{r.name}</span>
                    </span>
                    <span className="shrink-0 font-bold">{r.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {showWin && result && !spinning && <WinDialog result={result} onClose={closeWin} />}
    </section>
  )
}

export function LuckyHub() {
  return (
    <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
      <LuckyWheel />
      <LiveLottery />
    </div>
  )
}
