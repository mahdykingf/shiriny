'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BadgeCheck, Check, Gift, Loader2, LogOut, MessageSquareText, PartyPopper, ShieldCheck, Smartphone, Sparkles, Star, Ticket, UserRound, Wallet } from 'lucide-react'
import { useStore } from '@/lib/store'
import { INVITE_BONUS, MIN_ORDER, POINT_VALUE, WELCOME_POINTS } from '@/lib/seed'
import { isValidMobile, normalizeDigits, normalizePhone, toFa } from '@/lib/format'
import { useAnimatedNumber } from '@/lib/use-animated-number'
import { cn } from '@/lib/utils'
import { Toman } from '@/components/ui/toman'
import { Tilt } from './tilt'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

type Step = 'phone' | 'otp' | 'name' | 'done'

const STEPS: { id: Step; label: string }[] = [
  { id: 'phone', label: 'شماره موبایل' },
  { id: 'otp', label: 'کد تأیید' },
  { id: 'name', label: 'اطلاعات شما' },
  { id: 'done', label: 'خوش آمدید' },
]

const OTP_LENGTH = 5
const RESEND_SECONDS = 60
const MAX_ATTEMPTS = 5

function makeCode() {
  return String(Math.floor(10000 + Math.random() * 90000))
}

/** ارتباط با /api/users (ثبت‌نام و رضایت‌ها روی سرور) */
async function callUsers(body: Record<string, unknown>) {
  const res = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.')
  return data
}

/** سوییچ دریافت/لغو پیامک تخفیف‌ها برای کاربر واردشده */
function SmsToggle({ phone }: { phone: string }) {
  const [sms, setSms] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    callUsers({ action: 'lookup', phone })
      .then((d) => alive && setSms(d.sms === true))
      .catch(() => alive && setSms(null))
    return () => {
      alive = false
    }
  }, [phone])
  if (sms === null) return null
  return (
    <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-muted/60 p-3 text-start text-sm leading-6">
      <input
        type="checkbox"
        checked={sms}
        disabled={busy}
        onChange={async (e) => {
          const next = e.target.checked
          setBusy(true)
          try {
            await callUsers({ action: 'sms', phone, sms: next })
            setSms(next)
          } catch {
            /* بدون تغییر */
          } finally {
            setBusy(false)
          }
        }}
        className="mt-1 size-5 shrink-0 accent-[var(--cocoa)]"
      />
      <span>دریافت پیامک تخفیف‌ها و پیشنهادهای ویژه</span>
    </label>
  )
}

const onlyDigits = (v: string) => normalizeDigits(v).replace(/\D/g, '')

/** ۰۹۱۲ ۳۴۵ ۶۷۸۹ (نمایش در حین تایپ) */
function spaced(d: string) {
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7, 11)].filter(Boolean).join(' ')
}

/** کارت باشگاه مشتریان: با تایپ شماره زنده پر می‌شود و در پایان با نام و امتیاز واقعی نمایش داده می‌شود */
function MemberCard({ name, phone, points, className }: { name?: string; phone: string; points?: number; className?: string }) {
  const digits = onlyDigits(phone)
  const slots = (digits + '•'.repeat(11)).slice(0, 11)
  const shown = `${slots.slice(0, 4)} ${slots.slice(4, 7)} ${slots.slice(7, 11)}`
  return (
    <Tilt max={9} className={cn('w-full max-w-sm', className)}>
      <div className="relative aspect-[1.65] overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-[#2b170d] via-[#5a331d] to-[#b4712f] p-5 text-cream shadow-[0_28px_50px_-18px_rgb(43_23_13/0.75)]">
        <div className="pointer-events-none absolute -end-10 -top-10 size-40 rounded-full bg-[#f6c36b]/30 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-12 -start-8 size-36 rounded-full bg-[#ff9fbd]/25 blur-2xl" aria-hidden />
        <div className="card-shine pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative flex h-full flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-full bg-cream/15 backdrop-blur" aria-hidden>
                <svg viewBox="0 0 32 32" className="size-6">
                  <circle cx="16" cy="16" r="12" fill="#e7a860" />
                  <circle cx="11" cy="12" r="2" fill="#3a2115" />
                  <circle cx="19" cy="10" r="1.6" fill="#3a2115" />
                  <circle cx="20" cy="19" r="2.2" fill="#3a2115" />
                  <circle cx="12" cy="20" r="1.5" fill="#3a2115" />
                </svg>
              </span>
              <span className="leading-tight">
                <span className="block font-display text-lg">باشگاه شایسته</span>
                <span className="block text-[10px] text-cream/70">کارت مشتری</span>
              </span>
            </div>
            <span className="flex h-7 w-10 items-center justify-center rounded-md bg-gradient-to-br from-[#f7d98b] to-[#c89534] shadow-inner" aria-hidden>
              <span className="h-4 w-6 rounded-sm border border-[#7a5412]/40" />
            </span>
          </div>
          <div>
            <p className="font-mono text-lg tracking-[0.18em] sm:text-xl" dir="ltr" aria-label="شمارهٔ موبایل">{shown}</p>
            <div className="mt-2 flex items-end justify-between gap-3 text-sm">
              <span className="truncate font-bold">{name || 'مشتری عزیز'}</span>
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-cream/15 px-3 py-1 text-xs font-bold backdrop-blur">
                <Star className="size-3.5 fill-[#f6c36b] text-[#f6c36b]" aria-hidden /> {toFa(points ?? WELCOME_POINTS)} امتیاز
              </span>
            </div>
          </div>
        </div>
      </div>
    </Tilt>
  )
}

const CONFETTI = ['#ff4f8b', '#ffc21a', '#2fc4a0', '#9b6bff', '#4f8bff', '#ff8a2b']
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        left: ((i * 37) % 100) + '%',
        color: CONFETTI[i % CONFETTI.length],
        cx: ((i % 7) - 3) * 22 + 'px',
        cr: 180 + ((i * 53) % 540) + 'deg',
        cd: 1.6 + ((i * 7) % 10) / 10 + 's',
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

/** حلقهٔ شمارش معکوس ارسال مجدد */
function TimerRing({ seconds }: { seconds: number }) {
  const r = 18
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex size-11 items-center justify-center" aria-hidden>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-muted" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - seconds / RESEND_SECONDS)} className="text-cocoa transition-[stroke-dashoffset] duration-1000 ease-linear" />
      </svg>
      <span className="text-xs font-bold">{toFa(seconds)}</span>
    </span>
  )
}

export function AuthFlow() {
  const { user, users, points, hydrated, loginUser, syncAccount, registerUser, logoutUser } = useStore()
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''))
  const [name, setName] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [smsConsent, setSmsConsent] = useState(false)
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [attempts, setAttempts] = useState(0)
  const [isNew, setIsNew] = useState(false)
  const [bonus, setBonus] = useState(0)
  const [inviteCode, setInviteCode] = useState('')
  const [inviteBonus, setInviteBonus] = useState(0)
  const [inviteNote, setInviteNote] = useState('')
  // لینک دعوت: /login?invite=CODE
  useEffect(() => {
    try {
      const c = new URLSearchParams(window.location.search).get('invite')
      if (c) setInviteCode(c.slice(0, 12).toUpperCase())
    } catch {
      /* نادیده */
    }
  }, [])
  const refs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    if (seconds <= 0) return
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [seconds])

  useEffect(() => {
    if (step === 'otp') refs.current[0]?.focus()
  }, [step])

  const stepIndex = STEPS.findIndex((s) => s.id === step)
  const phoneDigits = onlyDigits(phone)
  const phoneOk = isValidMobile(phone)
  const inputCls = 'w-full rounded-2xl border-2 border-border bg-white px-4 py-3.5 outline-none transition-[border-color,box-shadow] focus:border-cocoa focus:shadow-[0_0_0_4px_rgb(58_33_21/0.1)]'
  const earned = useAnimatedNumber(step === 'done' ? (bonus || points) : 0, 900)

  function fail(msg: string) {
    setError(msg)
    setShake(true)
    setTimeout(() => setShake(false), 520)
    if (typeof navigator !== 'undefined') navigator.vibrate?.([30, 40, 30])
  }

  function sendCode(e?: React.FormEvent) {
    e?.preventDefault()
    if (!phoneOk) return fail('شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.')
    setError('')
    setBusy(true)
    setTimeout(() => {
      setCode(makeCode())
      setDigits(Array(OTP_LENGTH).fill(''))
      setAttempts(0)
      setSeconds(RESEND_SECONDS)
      setBusy(false)
      setStep('otp')
    }, 700)
  }

  function verify(value: string) {
    if (value.length !== OTP_LENGTH) return fail('کد تأیید را کامل وارد کنید.')
    if (attempts >= MAX_ATTEMPTS) return fail('تعداد تلاش‌ها بیش از حد مجاز است. کد جدید دریافت کنید.')
    if (value !== code) {
      setAttempts((a) => a + 1)
      setDigits(Array(OTP_LENGTH).fill(''))
      refs.current[0]?.focus()
      return fail('کد واردشده درست نیست.')
    }
    setError('')
    const normalized = normalizePhone(phone)
    setBusy(true)
    void (async () => {
      try {
        const local = users[normalized]
        if (local) {
          // حساب روی همین دستگاه هست؛ نسخهٔ سرور را (در صورت نبودن) بدون هیچ رضایتی همگام می‌کنیم
          loginUser(normalized)
          void callUsers({ action: 'touch', phone: normalized, name: local.name }).catch(() => undefined)
          setIsNew(false)
          setStep('done')
          return
        }
        const found = await callUsers({ action: 'lookup', phone: normalized }).catch(() => null)
        if (found?.exists === true) {
          const foundName = typeof found.name === 'string' && found.name ? found.name : 'مشتری'
          // نشست کیف پول (کوکی) برای دستگاه جدید
          await callUsers({ action: 'touch', phone: normalized, name: foundName }).catch(() => undefined)
          syncAccount(normalized, foundName)
          setIsNew(false)
          setStep('done')
        } else {
          setIsNew(true)
          setStep('name')
        }
      } finally {
        setBusy(false)
      }
    })()
  }

  function setDigit(i: number, raw: string) {
    const d = onlyDigits(raw)
    if (!d) {
      setDigits((cur) => cur.map((x, k) => (k === i ? '' : x)))
      return
    }
    // پشتیبانی از چسباندن چند رقم
    const next = [...digits]
    d.split('').slice(0, OTP_LENGTH - i).forEach((ch, k) => (next[i + k] = ch))
    setDigits(next)
    refs.current[Math.min(OTP_LENGTH - 1, i + d.length)]?.focus()
    if (next.every(Boolean)) verify(next.join(''))
  }

  async function finishRegister(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (name.trim().length < 2) return fail('لطفاً نام خود را وارد کنید.')
    if (!accepted) return fail('برای ثبت‌نام، پذیرش قوانین و حریم خصوصی ضروری است.')
    setError('')
    setBusy(true)
    try {
      const normalized = normalizePhone(phone)
      // ثبت‌نام و رضایت‌ها روی سرور ذخیره می‌شود (مدیر در پنل می‌بیند)
      const res = await callUsers({ action: 'register', phone: normalized, name: name.trim(), terms: true, sms: smsConsent, inviteCode: inviteCode.trim() || undefined })
      setInviteBonus(typeof res.inviteBonus === 'number' ? res.inviteBonus : 0)
      setInviteNote(typeof res.inviteNote === 'string' ? res.inviteNote : '')
      if (res.isNew === false) {
        syncAccount(normalized, name.trim())
        setBonus(0)
        setIsNew(false)
      } else {
        setBonus(registerUser(normalized, name.trim(), true))
      }
      setStep('done')
    } catch (err) {
      fail(err instanceof Error ? err.message : 'ثبت‌نام انجام نشد؛ دوباره تلاش کنید.')
    } finally {
      setBusy(false)
    }
  }

  if (!hydrated) return <div className="mx-auto h-96 max-w-4xl" />

  if (user && step !== 'done') {
    return (
      <section className="mx-auto grid max-w-4xl items-center gap-8 rounded-[2.5rem] bg-white p-6 soft-shadow md:grid-cols-[1fr_1fr] md:p-10">
        <div className="flex justify-center"><MemberCard name={user.name} phone={user.phone} points={points} /></div>
        <div className="text-center md:text-start">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-mint md:mx-0"><UserRound className="size-7" aria-hidden /></span>
          <h1 className="mt-4 font-display text-3xl">{user.name} عزیز، خوش آمدید</h1>
          <p className="mt-1 text-sm text-muted-foreground" dir="ltr">{user.phone}</p>
          <p className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full bg-butter px-4 py-2 text-sm font-bold md:mx-0">
            <Star className="size-4 fill-cocoa" aria-hidden /> {toFa(points)} امتیاز (<Toman value={points * POINT_VALUE} /> تخفیف)
          </p>
          <SmsToggle phone={user.phone} />
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Link href="/#shop" className="btn-3d rounded-full bg-cocoa py-3 text-center font-bold text-cream">رفتن به فروشگاه</Link>
            <Link href="/track" className="btn-3d rounded-full bg-muted py-3 text-center font-bold">پیگیری سفارش‌ها</Link>
          </div>
          <button type="button" onClick={logoutUser} className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-cocoa">
            <LogOut className="size-4" aria-hidden /> خروج از حساب
          </button>
        </div>
      </section>
    )
  }

  const benefits = [
    { icon: Gift, text: `${toFa(WELCOME_POINTS)} امتیاز هدیهٔ ثبت‌نام` },
    { icon: Ticket, text: 'امتیاز هر خرید = تخفیف خرید بعدی' },
    { icon: ShieldCheck, text: 'پیگیری آسان همهٔ سفارش‌ها' },
  ]

  return (
    <section className="mx-auto grid max-w-5xl overflow-hidden rounded-[2.5rem] bg-white shadow-[0_30px_70px_-28px_rgb(58_33_21/0.45)] md:grid-cols-[1fr_1.05fr]">
      {/* ───── سمت بصری ───── */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#e9c59b] via-[#f3dcb4] to-[#fbeccc] p-8 md:flex" style={{ perspective: '1200px' }}>
        <div className="pointer-events-none absolute -start-20 -top-20 size-72 rounded-full bg-white/50 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -end-16 size-72 rounded-full bg-[#ff9fbd]/30 blur-3xl" aria-hidden />
        {['start-[12%] top-[40%] bg-candy', 'end-[14%] top-[26%] bg-mint', 'start-[20%] bottom-[30%] bg-butter', 'end-[22%] bottom-[22%] bg-[#9b6bff]/70'].map((c, i) => (
          <span key={i} className={cn('pointer-events-none absolute h-1.5 w-5 animate-float rounded-full', c)} style={{ transform: `rotate(${i * 47 + 20}deg)`, animationDelay: `${i * 0.7}s` }} aria-hidden />
        ))}
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-sm font-bold backdrop-blur">
            <Sparkles className="size-4" aria-hidden /> باشگاه مشتریان شایسته
          </span>
          <h2 className="mt-5 text-balance font-display text-4xl leading-tight">هر شیرینی، یک هدیهٔ کوچک</h2>
        </div>
        <div className="relative my-6 flex justify-center">
          <MemberCard phone={phone} name={name.trim()} points={WELCOME_POINTS} />
        </div>
        <ul className="relative grid gap-2 text-sm font-medium">
          {benefits.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2 backdrop-blur">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-cocoa text-cream"><Icon className="size-4" aria-hidden /></span>
              {text}
            </li>
          ))}
        </ul>
      </aside>

      {/* ───── فرم ───── */}
      <div className="relative p-6 md:p-10">
        {step === 'done' && <Confetti />}

        <ol className="grid grid-cols-4 gap-2" aria-label="مراحل ورود">
          {STEPS.map((s, i) => (
            <li key={s.id} className="min-w-0" aria-current={i === stepIndex ? 'step' : undefined}>
              <span className={cn('block h-1.5 rounded-full transition-colors duration-500', i < stepIndex ? 'bg-cocoa' : i === stepIndex ? 'bg-gradient-to-l from-caramel to-cocoa' : 'bg-muted')} />
              <span className={cn('mt-1.5 flex items-center gap-1 truncate text-[11px] font-bold', i === stepIndex ? 'text-cocoa' : 'text-muted-foreground', i !== stepIndex && 'max-sm:invisible')}>
                {i < stepIndex && <Check className="size-3" aria-hidden />} {s.label}
              </span>
            </li>
          ))}
        </ol>

        <div key={step} className="animate-in fade-in slide-in-from-bottom-3 duration-500">
          {step === 'phone' && (
            <form onSubmit={sendCode} className="mt-6 flex flex-col gap-4" noValidate>
              <div className="md:hidden"><MemberCard phone={phone} points={WELCOME_POINTS} className="mx-auto max-w-[17rem]" /></div>
              <div>
                <h1 className="font-display text-3xl md:text-4xl">ورود یا ثبت‌نام</h1>
                <p className="mt-2 leading-7 text-muted-foreground">با شمارهٔ موبایل وارد شوید؛ اگر عضو نیستید همین‌جا حساب شما ساخته می‌شود و {toFa(WELCOME_POINTS)} امتیاز هدیه می‌گیرید.</p>
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                شماره موبایل
                <span className={cn('relative block', shake && 'animate-shake')}>
                  <Smartphone className="pointer-events-none absolute top-1/2 start-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    className={cn(inputCls, 'field-ltr ps-12 pe-12 text-lg tracking-wider', phoneOk && 'border-[#2fc4a0]')}
                    value={spaced(phoneDigits)}
                    onChange={(e) => setPhone(onlyDigits(e.target.value).slice(0, 11))}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="0912 345 6789"
                    dir="ltr"
                    maxLength={13}
                    autoFocus
                    aria-invalid={Boolean(error)}
                  />
                  {phoneOk && <BadgeCheck className="absolute top-1/2 end-4 size-6 -translate-y-1/2 text-[#1fa588]" aria-label="شماره معتبر است" />}
                </span>
              </label>
              {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
              <button type="submit" disabled={busy} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-4 font-bold text-cream disabled:opacity-70">
                {busy && <Loader2 className="size-5 animate-spin" aria-hidden />} دریافت کد تأیید
              </button>
              <p className="text-center text-xs leading-6 text-muted-foreground">تأیید پذیرش <Link href="/terms" target="_blank" className="underline underline-offset-4">قوانین</Link> و <Link href="/privacy" target="_blank" className="underline underline-offset-4">حریم خصوصی</Link> در مرحلهٔ ثبت‌نام انجام می‌شود.</p>
            </form>
          )}

          {step === 'otp' && (
            <div className="mt-6 flex flex-col gap-4">
              <div>
                <h1 className="font-display text-3xl md:text-4xl">کد تأیید را وارد کنید</h1>
                <p className="mt-2 leading-7 text-muted-foreground">
                  کد {toFa(OTP_LENGTH)} رقمی برای <strong dir="ltr" className="text-foreground">{toFa(normalizePhone(phone))}</strong> ارسال شد.{' '}
                  <button type="button" onClick={() => { setStep('phone'); setError('') }} className="inline-flex items-center gap-1 font-bold text-cocoa underline underline-offset-4">
                    <ArrowRight className="size-3.5" aria-hidden /> ویرایش شماره
                  </button>
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-butter/50 p-3 text-sm">
                <MessageSquareText className="mt-0.5 size-5 shrink-0" aria-hidden />
                <p className="leading-6">
                  <strong>نسخهٔ نمایشی:</strong> پیامکی ارسال نمی‌شود. کد تأیید شما <strong dir="ltr" className="rounded-md bg-white px-2 py-0.5 tracking-widest">{toFa(code)}</strong> است.
                  <button type="button" onClick={() => setDigit(0, code)} className="ms-2 font-bold underline underline-offset-4">پر کردن خودکار</button>
                </p>
              </div>

              <div className={cn('flex justify-center gap-1.5 min-[400px]:gap-2.5', shake && 'animate-shake')} dir="ltr" role="group" aria-label="کد تأیید">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => { refs.current[i] = el }}
                    value={d}
                    inputMode="numeric"
                    data-keep-size
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    aria-label={`رقم ${toFa(i + 1)}`}
                    maxLength={OTP_LENGTH}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus()
                      if (e.key === 'Enter') verify(digits.join(''))
                    }}
                    className={cn(
                      'aspect-square h-auto min-w-0 max-w-12 flex-1 rounded-2xl border-2 bg-white text-center text-2xl font-bold outline-none transition-all focus:-translate-y-0.5 focus:border-cocoa focus:shadow-[0_0_0_4px_rgb(58_33_21/0.1)] md:max-w-14',
                      busy && digits.every(Boolean) ? 'border-[#2fc4a0] bg-mint/40' : d ? 'border-cocoa' : 'border-border',
                      error && 'border-destructive',
                    )}
                  />
                ))}
              </div>

              {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-center text-sm font-medium text-destructive">{error}</p>}

              <button type="button" disabled={busy || digits.some((d) => !d)} onClick={() => verify(digits.join(''))} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-4 font-bold text-cream disabled:opacity-60">
                {busy && <Loader2 className="size-5 animate-spin" aria-hidden />} تأیید و ادامه
              </button>

              <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground" aria-live="polite">
                {seconds > 0 ? (
                  <>
                    <TimerRing seconds={seconds} /> ارسال مجدد کد تا {toFa(seconds)} ثانیه دیگر
                  </>
                ) : (
                  <button type="button" onClick={() => sendCode()} className="font-bold text-cocoa underline underline-offset-4">ارسال مجدد کد</button>
                )}
              </div>
            </div>
          )}

          {step === 'name' && (
            <form onSubmit={finishRegister} className="mt-6 flex flex-col gap-4" noValidate>
              <div>
                <h1 className="font-display text-3xl md:text-4xl">تقریباً تمام شد!</h1>
                <p className="mt-2 leading-7 text-muted-foreground">نام خود را وارد کنید تا کارت باشگاه شما ساخته شود و {toFa(WELCOME_POINTS)} امتیاز هدیه بگیرید.</p>
              </div>
              <div className="md:hidden"><MemberCard phone={phone} name={name.trim()} points={WELCOME_POINTS} className="mx-auto max-w-[17rem]" /></div>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                نام و نام خانوادگی
                <span className={cn('relative block', shake && 'animate-shake')}>
                  <UserRound className="pointer-events-none absolute top-1/2 start-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input className={cn(inputCls, 'ps-12')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus />
                </span>
              </label>
              <div className="flex flex-col gap-2.5 rounded-2xl bg-muted/60 p-3 text-sm leading-6">
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--cocoa)]" aria-required="true" />
                  <span>
                    <Link href="/terms" target="_blank" className="font-bold underline underline-offset-4">قوانین و مقررات</Link> و{' '}
                    <Link href="/privacy" target="_blank" className="font-bold underline underline-offset-4">حریم خصوصی</Link> سایت را خوانده‌ام و می‌پذیرم. <span className="text-destructive">*</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={smsConsent} onChange={(e) => setSmsConsent(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--cocoa)]" />
                  <span>اجازه می‌دهم شیرینی‌پزی شایسته، پیامک تخفیف‌ها و پیشنهادهای ویژه (مثل جشنواره‌ها و قرعه‌کشی) را برایم ارسال کند. <span className="text-muted-foreground">(اختیاری؛ هر زمان قابل لغو است)</span></span>
                </label>
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                کد دعوت <span className="font-normal text-muted-foreground">(اختیاری؛ اگر دوستتان کد داده، <Toman value={INVITE_BONUS} /> هدیهٔ کیف پول می‌گیرید)</span>
                <input
                  className={cn(inputCls, 'text-center font-mono tracking-[0.35em] uppercase')}
                  dir="ltr"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.slice(0, 12))}
                  placeholder="ABC123"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-label="کد دعوت"
                />
              </label>
              <div className="flex items-center gap-3 rounded-2xl bg-mint/40 p-3 text-sm font-medium">
                <Gift className="size-6 shrink-0" aria-hidden /> {toFa(WELCOME_POINTS)} امتیاز بلافاصله به حساب شما اضافه می‌شود.
              </div>
              {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
              <button type="submit" disabled={busy} className="btn-3d flex items-center justify-center gap-2 rounded-full bg-cocoa py-4 font-bold text-cream disabled:opacity-70">
                {busy && <Loader2 className="size-5 animate-spin" aria-hidden />} ساخت کارت و تکمیل ثبت‌نام
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="relative mt-6 flex flex-col items-center gap-3 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-butter animate-in zoom-in-50 duration-500"><PartyPopper className="size-8" aria-hidden /></span>
              <h1 className="font-display text-3xl md:text-4xl">{isNew ? 'ثبت‌نام شما کامل شد!' : 'خوش برگشتید!'}</h1>
              <MemberCard name={user?.name} phone={phone} points={bonus > 0 ? earned : points} className="mt-2" />
              {bonus > 0 && (
                <p className="flex items-center gap-2 rounded-full bg-butter px-5 py-2 text-sm font-bold" role="status">
                  <Star className="size-5 fill-cocoa" aria-hidden /> {toFa(bonus)} امتیاز هدیه گرفتید (<Toman value={bonus * POINT_VALUE} /> تخفیف)
                </p>
              )}
              {inviteBonus > 0 && (
                <p className="flex items-center gap-2 rounded-full bg-mint px-5 py-2 text-sm font-bold" role="status">
                  <Wallet className="size-5" aria-hidden /> <Toman value={inviteBonus} /> هدیهٔ کد دعوت به کیف پول شما اضافه شد
                </p>
              )}
              {inviteNote && <p className="rounded-2xl bg-muted px-4 py-2 text-xs leading-6" role="status">{inviteNote}</p>}
              <p className="text-xs leading-6 text-muted-foreground">حداقل مبلغ خرید <Toman value={MIN_ORDER} /> است.</p>
              <div className="mt-1 grid w-full gap-2 sm:grid-cols-2">
                <Link href="/#shop" className="btn-3d rounded-full bg-cocoa py-3.5 text-center font-bold text-cream">شروع خرید</Link>
                {CUSTOM_CAKE_ENABLED ? (
                  <Link href="/studio" className="btn-3d rounded-full bg-muted py-3.5 text-center font-bold">طراحی کیک</Link>
                ) : (
                  <Link href="/#vitrine" className="btn-3d rounded-full bg-muted py-3.5 text-center font-bold">ویترین کیک‌ها</Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
