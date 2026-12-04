'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArrowLeft, ArrowRight, Bookmark, Cake, Check, Copy, Shapes, CreditCard, Dices, Droplets, Layers, PartyPopper, PenLine, Palette, Scale, Sparkles, Star, Trophy, Undo2, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { useStore } from '@/lib/store'
import { DEPOSIT_PERCENT, MIN_ORDER, calcDeposit } from '@/lib/seed'
import { CAKE_MESSAGE_MAX, GROUP_LABEL, cleanCakeMessage } from '@/lib/cake'
import { toFa, uid } from '@/lib/format'
import { useAnimatedNumber } from '@/lib/use-animated-number'
import { cn } from '@/lib/utils'
import type { BuilderOption, CakeDesign, OptionGroup } from '@/lib/types'
import type { Sprite, Tex } from './cake-preview'
import { CakeStage } from './cake-stage'
import { playSfx } from '@/lib/sfx'
import { CheckoutForm } from './checkout-form'
import { PhotoDropzone, type ReferencePhoto } from './photo-dropzone'
import { Toman } from '@/components/ui/toman'

type Step = { title: string; groups: OptionGroup[]; hint: string; icon: LucideIcon; kind?: 'text' | 'checkout' }

const STEPS: Step[] = [
  { title: 'پایه کیک', groups: ['base'], icon: Cake, hint: 'قیمت هر طعم، قیمت کامل کیک یک‌طبقه (حدود ۱٫۵ کیلو) است؛ طبقات و تزئینات بعداً به آن اضافه می‌شود.' },
  { title: 'شکل کیک', groups: ['shape'], icon: Shapes, hint: 'گرد، مربعی یا مستطیلی؛ مابه‌التفاوت قالب کنار هر گزینه است و پیش‌نمایش با انتخاب شما عوض می‌شود.' },
  { title: 'اندازه و طبقات', groups: ['layers'], icon: Layers, hint: 'هر طبقه بالاتر، کیک بزرگ‌تر و مهمان‌های بیشتر. وزن و تعداد نفرات کنار هر گزینه است.' },
  { title: 'فیلینگ', groups: ['filling'], icon: Droplets, hint: 'مغز خوشمزهٔ بین لایه‌ها.' },
  { title: 'رویه', groups: ['frosting'], icon: Palette, hint: 'رنگ و جنس خامه روی کیک.' },
  { title: 'دریپ و تاپینگ', groups: ['drip', 'topping'], icon: Sparkles, hint: 'دریپ روی لبه‌ها و هر تعداد تاپینگ که دوست دارید.' },
  { title: 'لوازم جشن', groups: ['addon'], icon: PartyPopper, hint: 'شمع، فشفشه، تاج و تاپر؛ چند مورد را با هم انتخاب کنید.' },
  { title: 'نوشته و عکس مدل', groups: [], icon: PenLine, kind: 'text', hint: 'متن دلخواه روی کیک را بنویسید و اگر مدل خاصی مدنظرتان است، عکسش را بفرستید.' },
  { title: 'تحویل و پرداخت', groups: [], icon: CreditCard, kind: 'checkout', hint: 'تاریخ تحویل را انتخاب و بیعانه را پرداخت کنید.' },
]

const MULTI: OptionGroup[] = ['topping', 'addon']
const GROUP_TITLE: Record<OptionGroup, string> = { ...GROUP_LABEL, topping: 'تاپینگ (چند انتخابی)', addon: 'لوازم جشن (چند انتخابی)' }
type SingleGroup = 'base' | 'shape' | 'layers' | 'filling' | 'frosting' | 'drip'
const SINGLES: SingleGroup[] = ['base', 'shape', 'layers', 'filling', 'frosting', 'drip']
const XP_PER_STEP = 15

const pickRandom = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
const sample = <T,>(arr: T[], max: number) => [...arr].sort(() => Math.random() - 0.5).slice(0, Math.floor(Math.random() * (max + 1)))

/** تصویر گزینه: عکس واقعی؛ برای طبقات، پشتهٔ طبقه‌ها با بافت اسفنج */
function OptionThumb({ o, spongeImage }: { o: BuilderOption; spongeImage?: string }) {
  if (o.group === 'shape') {
    // نمای بالای قالب: گرد / مربع / مستطیل (CSS خالص، بدون عکس)
    const box = o.meta === 'rect' ? 'h-14 w-24 rounded-xl' : o.meta === 'square' ? 'size-16 rounded-xl' : 'size-16 rounded-full'
    return (
      <span className="flex h-24 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-muted to-secondary" aria-hidden>
        <span
          className={cn('border-2 border-black/10 shadow-md', box)}
          style={{ backgroundColor: '#e8cf9a', backgroundImage: spongeImage ? `url(${spongeImage})` : undefined, backgroundSize: 'cover', boxShadow: 'inset 0 0 0 5px rgba(255,255,255,0.55), 0 4px 10px rgba(58,33,21,0.18)' }}
        />
      </span>
    )
  }
  if (o.group === 'layers') {
    const n = Number(o.meta ?? 1)
    return (
      <span className="flex h-24 w-full flex-col-reverse items-center justify-start gap-0.5 overflow-hidden rounded-2xl bg-gradient-to-b from-muted to-secondary p-2" aria-hidden>
        {Array.from({ length: n }).map((_, i) => (
          <span
            key={i}
            className="h-5 rounded-md border border-black/10 shadow-sm"
            style={{
              width: `${100 - i * 24}%`,
              backgroundColor: '#e8cf9a',
              backgroundImage: spongeImage ? `url(${spongeImage})` : undefined,
              backgroundSize: 'cover',
            }}
          />
        ))}
      </span>
    )
  }
  if (!o.image) {
    return (
      <span className="flex h-24 w-full items-center justify-center rounded-2xl bg-[repeating-linear-gradient(45deg,#eee,#eee_6px,#fff_6px,#fff_12px)] text-xs text-muted-foreground" aria-hidden>
        بدون
      </span>
    )
  }
  const isCutout = o.group === 'topping' || o.group === 'addon'
  return (
    <span className="flex h-24 w-full items-center justify-center overflow-hidden rounded-2xl" style={{ background: isCutout ? '#f3e3cc' : o.color }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={o.image} alt="" loading="lazy" decoding="async" width={160} height={80} className={cn('h-full w-full', isCutout ? 'object-contain p-1.5' : 'object-cover')} />
    </span>
  )
}


/** انفجار کوچک ذره‌ها هنگام انتخاب (فقط CSS؛ با prefers-reduced-motion خاموش می‌شود) */
function Burst() {
  const dots = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2
    return { dx: Math.round(Math.cos(angle) * 38), dy: Math.round(Math.sin(angle) * 38), c: ['#e6b422', '#e23b4e', '#7ac7e8', '#9bc46a'][i % 4] }
  })
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {dots.map((d, i) => (
        <span key={i} className="burst-dot" style={{ backgroundColor: d.c, ['--dx' as string]: `${d.dx}px`, ['--dy' as string]: `${d.dy}px` }} />
      ))}
    </span>
  )
}

/** طرح ذخیره‌شدهٔ کاربر (فقط روی همین دستگاه) */
type SavedDesign = { id: string; name: string; design: CakeDesign; total: number }
const SAVED_KEY = 'shayesteh-saved-designs-v1'
const MAX_SAVED = 6

type Achievement = { id: string; label: string; hint: string; unlocked: boolean }

export function CakeStudio() {
  const { options } = useStore()
  const byGroup = useCallback((g: OptionGroup) => options.filter((o) => o.group === g), [options])
  const find = useCallback((id: string) => options.find((o) => o.id === id), [options])

  const [step, setStep] = useState(0)
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]))
  const [design, setDesign] = useState<CakeDesign>(() => ({
    base: options.find((o) => o.group === 'base')?.id ?? '',
    shape: options.find((o) => o.group === 'shape')?.id ?? '',
    layers: options.find((o) => o.group === 'layers')?.id ?? '',
    filling: options.find((o) => o.group === 'filling')?.id ?? '',
    frosting: options.find((o) => o.group === 'frosting')?.id ?? '',
    drip: options.find((o) => o.group === 'drip')?.id ?? '',
    toppings: [],
    addons: [],
    message: '',
  }))
  const [photo, setPhoto] = useState<ReferencePhoto | null>(null)
  const [burst, setBurst] = useState<{ id: string; n: number } | null>(null)
  const [bump, setBump] = useState(0)
  const [delta, setDelta] = useState<{ n: number; v: number } | null>(null)
  const [undo, setUndo] = useState<CakeDesign | null>(null)
  const [toast, setToast] = useState('')
  const [sound, setSound] = useState(true)
  const pickCount = useRef(0)
  const [saved, setSaved] = useState<SavedDesign[]>([])
  const chipsRef = useRef<HTMLOListElement>(null)
  const prevTotal = useRef<number | null>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem('shayesteh-sfx') === 'off') setSound(false)
    } catch {
      /* ignore */
    }
  }, [])
  // طرح‌های ذخیره‌شده (localStorage؛ ساختار ناقص یا خراب نادیده گرفته می‌شود)
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as unknown
      if (!Array.isArray(raw)) return
      const ok = raw.filter((x): x is SavedDesign => typeof x === 'object' && x !== null && typeof (x as SavedDesign).id === 'string' && typeof (x as SavedDesign).name === 'string' && typeof (x as SavedDesign).design === 'object' && (x as SavedDesign).design !== null && Array.isArray((x as SavedDesign).design.toppings) && Array.isArray((x as SavedDesign).design.addons))
      setSaved(ok.slice(0, MAX_SAVED))
    } catch {
      /* ignore */
    }
  }, [])
  useEffect(() => {
    chipsRef.current?.children[step]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [step])
  const prevUnlocked = useRef<Set<string>>(new Set())

  // کاتالوگ دیرتر برسد یا مدیر گزینه‌ای را حذف کرده باشد: انتخاب‌های نامعتبر به اولین گزینهٔ هر گروه برمی‌گردد
  useEffect(() => {
    setDesign((d) => {
      let changed = false
      const next = { ...d }
      for (const g of SINGLES) {
        const cur = options.find((o) => o.id === d[g])
        if (!cur || cur.group !== g) {
          next[g] = byGroup(g)[0]?.id ?? ''
          changed = true
        }
      }
      const keep = (ids: string[], g: OptionGroup) => ids.filter((id) => options.some((o) => o.id === id && o.group === g))
      const toppings = keep(d.toppings, 'topping')
      const addons = keep(d.addons, 'addon')
      if (toppings.length !== d.toppings.length || addons.length !== d.addons.length) {
        next.toppings = toppings
        next.addons = addons
        changed = true
      }
      return changed ? next : d
    })
  }, [options, byGroup])

  const tex = (id: string, fallback: string): Tex => ({ color: find(id)?.color ?? fallback, image: find(id)?.image })
  const sprite = (id: string, fallback: string): Sprite => ({ shape: find(id)?.meta, color: find(id)?.color ?? fallback, image: find(id)?.image })

  const selectedIds = [design.base, design.shape, design.layers, design.filling, design.frosting, design.drip, ...design.toppings, ...design.addons]
  const selected = useMemo(
    () => selectedIds.map((id) => options.find((o) => o.id === id)).filter((o): o is BuilderOption => Boolean(o)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [design, options],
  )
  const total = selected.reduce((s, o) => s + o.price, 0)
  const shownTotal = useAnimatedNumber(total)
  const deposit = calcDeposit(total)
  const layersOpt = find(design.layers)
  const belowMin = total < MIN_ORDER

  // تغییر قیمت: برچسب شناور «+X تومان» و انیمیشن کوچک روی پیش‌نمایش
  useEffect(() => {
    if (prevTotal.current !== null && prevTotal.current !== total) {
      setDelta((d) => ({ n: (d?.n ?? 0) + 1, v: total - (prevTotal.current ?? 0) }))
      setBump((b) => b + 1)
    }
    prevTotal.current = total
  }, [total])
  useEffect(() => {
    if (!delta) return
    const t = setTimeout(() => setDelta(null), 1100)
    return () => clearTimeout(t)
  }, [delta])

  const achievements: Achievement[] = useMemo(
    () => [
      { id: 'tower', label: 'معمار سه‌طبقه', hint: 'سه طبقه انتخاب کنید', unlocked: Number(layersOpt?.meta ?? 1) >= 3 },
      { id: 'toppings', label: 'تاپینگ‌باز', hint: 'حداقل ۲ تاپینگ', unlocked: design.toppings.length >= 2 },
      { id: 'party', label: 'جشن‌گیر', hint: 'حداقل ۲ وسیلهٔ جشن', unlocked: design.addons.length >= 2 },
      { id: 'writer', label: 'نویسنده', hint: 'یک متن روی کیک بنویسید', unlocked: design.message.length > 0 },
      { id: 'muse', label: 'الهام‌بخش', hint: 'عکس مدل بفرستید', unlocked: Boolean(photo) },
    ],
    [layersOpt, design.toppings.length, design.addons.length, design.message, photo],
  )
  useEffect(() => {
    const now = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id))
    const fresh = achievements.find((a) => now.has(a.id) && !prevUnlocked.current.has(a.id))
    prevUnlocked.current = now
    if (fresh) {
      setToast(`دستاورد جدید: ${fresh.label}`)
      if (sound) playSfx('win')
      if (typeof navigator !== 'undefined') navigator.vibrate?.([12, 40, 18])
      const t = setTimeout(() => setToast(''), 2600)
      return () => clearTimeout(t)
    }
  }, [achievements]) // eslint-disable-line react-hooks/exhaustive-deps

  const xp = visited.size * XP_PER_STEP + achievements.filter((a) => a.unlocked).length * 10
  const maxXp = STEPS.length * XP_PER_STEP + achievements.length * 10
  const level = Math.min(5, 1 + Math.floor((xp / maxXp) * 5))

  function pick(o: BuilderOption) {
    const was = selectedIds.includes(o.id)
    if (sound) playSfx(was && MULTI.includes(o.group) ? 'off' : 'on', pickCount.current++)
    if (typeof navigator !== 'undefined') navigator.vibrate?.(10)
    setBurst((b) => ({ id: o.id, n: (b?.n ?? 0) + 1 }))
    setDesign((d) => {
      if (o.group === 'topping') return { ...d, toppings: d.toppings.includes(o.id) ? d.toppings.filter((x) => x !== o.id) : [...d.toppings, o.id] }
      if (o.group === 'addon') return { ...d, addons: d.addons.includes(o.id) ? d.addons.filter((x) => x !== o.id) : [...d.addons, o.id] }
      return { ...d, [o.group as SingleGroup]: o.id }
    })
  }

  function surprise() {
    if (sound) playSfx('win')
    if (typeof navigator !== 'undefined') navigator.vibrate?.([10, 30, 10])
    setUndo(design)
    setDesign((d) => ({
      ...d,
      base: pickRandom(byGroup('base'))?.id ?? d.base,
      layers: pickRandom(byGroup('layers'))?.id ?? d.layers,
      filling: pickRandom(byGroup('filling'))?.id ?? d.filling,
      frosting: pickRandom(byGroup('frosting'))?.id ?? d.frosting,
      drip: pickRandom(byGroup('drip'))?.id ?? d.drip,
      toppings: sample(byGroup('topping'), 3).map((o) => o.id),
      addons: sample(byGroup('addon'), 2).map((o) => o.id),
    }))
  }

  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }
  function persistSaved(list: SavedDesign[]) {
    setSaved(list)
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(list))
    } catch {
      /* حافظه پر یا حالت خصوصی */
    }
  }
  function saveCurrent() {
    if (saved.length >= MAX_SAVED) return flash(`حداکثر ${toFa(MAX_SAVED)} طرح؛ یکی را حذف کنید.`)
    persistSaved([...saved, { id: uid('d_'), name: `طرح ${toFa(saved.length + 1)}`, design: { ...design }, total }])
    if (sound) playSfx('on', 1)
    flash('طرح ذخیره شد.')
  }
  function loadSaved(s: SavedDesign) {
    // گزینه‌ای که مدیر بعداً حذف کرده، با انتخاب فعلی همان گروه جایگزین می‌شود
    const next: CakeDesign = { ...design, message: cleanCakeMessage(s.design.message) }
    for (const g of SINGLES) next[g] = options.some((o) => o.id === s.design[g] && o.group === g) ? s.design[g] : design[g]
    next.toppings = s.design.toppings.filter((id) => options.some((o) => o.id === id && o.group === 'topping'))
    next.addons = s.design.addons.filter((id) => options.some((o) => o.id === id && o.group === 'addon'))
    setUndo(design)
    setDesign(next)
    if (sound) playSfx('win')
    flash(`«${s.name}» بارگذاری شد.`)
  }
  function copySummary() {
    const text = ['کیک سفارشی شیرینی‌پزی شایسته', ...summary, `قیمت: ${total.toLocaleString('fa-IR')} تومان`].join('\n')
    void navigator.clipboard?.writeText(text).then(
      () => flash('خلاصهٔ طرح کپی شد.'),
      () => flash('کپی انجام نشد.'),
    )
  }

  function go(i: number) {
    const n = Math.max(0, Math.min(STEPS.length - 1, i))
    setStep(n)
    setVisited((v) => new Set(v).add(n))
    if (typeof window !== 'undefined' && window.innerWidth < 1024) document.getElementById('studio-quest')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function toggleSound() {
    setSound((v) => {
      const nv = !v
      try {
        localStorage.setItem('shayesteh-sfx', nv ? 'on' : 'off')
      } catch {
        /* ignore */
      }
      if (nv) playSfx('on', 3)
      return nv
    })
  }

  const isSelected = (o: BuilderOption) => selectedIds.includes(o.id)
  const current = STEPS[step]
  const isLast = step === STEPS.length - 1
  const preview = {
    tiers: Number(layersOpt?.meta ?? 1),
    shape: find(design.shape)?.meta ?? 'round',
    base: tex(design.base, '#f6dca0'),
    filling: tex(design.filling, '#fff3d6'),
    frosting: tex(design.frosting, '#fffaf3'),
    drip: tex(design.drip, 'transparent'),
    toppings: design.toppings.map((id) => sprite(id, '#e6b422')),
    addons: design.addons.map((id) => sprite(id, '#7ac7e8')),
    message: design.message,
  }
  const summary = selected
    .map((o) => `${GROUP_LABEL[o.group]}: ${o.name}`)
    .concat(design.message ? [`نوشته: ${design.message}`] : [])
    .concat(photo ? ['عکس مدل پیوست شد'] : [])
  const messageLen = Array.from(design.message).length

  function priceLines(o: BuilderOption) {
    const single = !MULTI.includes(o.group)
    const currentPrice = single ? (find(design[o.group as SingleGroup])?.price ?? 0) : 0
    const main = o.group === 'base' ? <Toman value={o.price} /> : o.price ? <Toman value={o.price} plus /> : 'بدون هزینه اضافه'
    return { main, sub: o.group === 'base' ? 'قیمت کیک یک‌طبقه' : undefined, totalWith: single ? total - currentPrice + o.price : undefined }
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pb-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-8 lg:pb-0">
      {/* ===== صحنهٔ سه‌بعدی + قیمت =====
          روی موبایل ستون چپ «contents» است تا صحنه به‌تنهایی بالای صفحه بچسبد (sticky) و گزینه‌ها زیرش اسکرول شوند. */}
      <div className="contents min-w-0 lg:sticky lg:top-28 lg:block lg:self-start">
        <div className="relative min-w-0 overflow-hidden rounded-[1.75rem] bg-[#f1dcc0] shadow-[0_10px_30px_-12px_rgb(58_33_21/0.45)] max-lg:sticky max-lg:top-[4.75rem] max-lg:z-30 max-lg:order-1 lg:rounded-[2.5rem]">
          <div className="absolute start-3 top-3 z-10 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-bold shadow-sm" aria-label={`سطح ${toFa(level)}`}>
            <Zap className="size-4 fill-butter text-caramel" aria-hidden /> سطح {toFa(level)}
            <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={maxXp} aria-valuenow={xp} aria-label="امتیاز طراحی">
              <span className="block h-full rounded-full bg-gradient-to-l from-caramel to-cocoa transition-all duration-500" style={{ width: `${Math.round((xp / maxXp) * 100)}%` }} />
            </span>
          </div>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={sound}
            aria-label={sound ? 'خاموش کردن صدا' : 'روشن کردن صدا'}
            className="absolute end-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-white/90 shadow-sm transition-transform active:scale-90"
          >
            {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
          </button>

          <div className="h-stage sm:h-[380px] lg:h-[480px]">
            <CakeStage design={preview} pulse={(burst?.n ?? 0) + bump} />
          </div>

          {layersOpt?.note && (
            <p className="absolute inset-x-0 bottom-2 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-full bg-white/85 px-3 py-1 text-xs font-bold shadow-sm sm:text-sm">
              <Scale className="size-4 shrink-0" aria-hidden /> <span className="truncate">{layersOpt.name}: {layersOpt.note}</span>
            </p>
          )}
        </div>

        <div className="min-w-0 max-lg:order-3 lg:mt-3">
        <div className="glass relative mt-3 rounded-3xl px-5 py-4">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">قیمت نهایی کیک</p>
                <p className="font-display text-3xl tabular-nums" aria-hidden><Toman value={shownTotal} /></p>
                <p className="sr-only" aria-live="polite">قیمت نهایی کیک <Toman value={total} /></p>
              </div>
              <div className="text-end">
                <p className="text-xs text-muted-foreground">بیعانه {toFa(DEPOSIT_PERCENT)}٪</p>
                <p className="font-bold tabular-nums"><Toman value={deposit} /></p>
              </div>
            </summary>
            <ul className="mt-3 space-y-1.5 border-t border-black/10 pt-3 text-sm">
              {selected.map((o) => (
                <li key={o.id} className="flex justify-between gap-3">
                  <span>{GROUP_LABEL[o.group]}: {o.name}</span>
                  <span className="shrink-0 text-muted-foreground">{o.group === 'base' ? <Toman value={o.price} /> : o.price ? <Toman value={o.price} plus /> : 'رایگان'}</span>
                </li>
              ))}
            </ul>
          </details>
          {delta && delta.v !== 0 && (
            <span key={delta.n} aria-hidden className={cn('animate-rise pointer-events-none absolute end-5 top-1 rounded-full px-2.5 py-0.5 text-xs font-bold', delta.v > 0 ? 'bg-butter text-cocoa' : 'bg-mint text-cocoa')}>
              {delta.v > 0 ? '+' : '−'} <Toman value={Math.abs(delta.v)} />
            </span>
          )}
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            {total > 0 ? <>هنگام ثبت سفارش {toFa(DEPOSIT_PERCENT)}٪ مبلغ (<Toman value={deposit} />) به‌عنوان بیعانه پرداخت می‌شود و مانده (<Toman value={total - deposit} />) پس از آماده شدن کیک تسویه می‌شود.</> : <>{toFa(DEPOSIT_PERCENT)}٪ مبلغ کیک هنگام ثبت سفارش به‌عنوان بیعانه پرداخت می‌شود.</>}
          </p>
          {belowMin && <p className="mt-1 text-xs font-bold text-destructive">حداقل مبلغ خرید <Toman value={MIN_ORDER} /> است.</p>}
        </div>

        {/* دستاوردها */}
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="دستاوردها">
          {achievements.map((a) => (
            <li key={a.id} title={a.hint} className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors', a.unlocked ? 'bg-cocoa text-cream' : 'bg-white/60 text-muted-foreground')}>
              {a.unlocked ? <Trophy className="size-3.5" aria-hidden /> : <Star className="size-3.5" aria-hidden />}
              {a.label}
              <span className="sr-only">{a.unlocked ? '(باز شد)' : `(قفل: ${a.hint})`}</span>
            </li>
          ))}
        </ul>

        {/* طرح‌های من: ذخیره/بارگذاری روی همین دستگاه + کپی خلاصهٔ طرح برای ارسال به دیگران */}
        <section className="mt-3 rounded-3xl bg-white/70 p-3" aria-label="طرح‌های من">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">طرح‌های من</h3>
            <div className="flex gap-2">
              <button type="button" onClick={saveCurrent} className="flex items-center gap-1.5 rounded-full bg-butter px-3 py-1.5 text-xs font-bold transition-transform hover:-translate-y-0.5">
                <Bookmark className="size-3.5" aria-hidden /> ذخیرهٔ این طرح
              </button>
              <button type="button" onClick={copySummary} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-bold transition-transform hover:-translate-y-0.5">
                <Copy className="size-3.5" aria-hidden /> کپی خلاصه
              </button>
            </div>
          </div>
          {saved.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {saved.map((s) => (
                <li key={s.id} className="flex items-center overflow-hidden rounded-full bg-cream ring-1 ring-black/10">
                  <button type="button" onClick={() => loadSaved(s)} className="px-3 py-1.5 text-xs font-bold hover:bg-butter/60">
                    {s.name} · <Toman value={s.total} />
                  </button>
                  <button type="button" onClick={() => persistSaved(saved.filter((x) => x.id !== s.id))} aria-label={`حذف ${s.name}`} className="px-2 py-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        </div>
      </div>

      {/* ===== ماموریت مرحله‌به‌مرحله ===== */}
      <div id="studio-quest" className="studio-quest min-w-0 rounded-[2rem] bg-white p-4 soft-shadow max-lg:order-2 md:p-8 lg:rounded-[2.5rem]">
        <ol ref={chipsRef} className="-mx-1 flex w-full min-w-0 max-w-full snap-x gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" aria-label="مراحل طراحی">
          {STEPS.map((s, i) => {
            const done = visited.has(i) && i < step
            return (
              <li key={s.title} className="snap-center">
                <button
                  type="button"
                  onClick={() => go(i)}
                  className={cn(
                    'flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-xs font-bold transition-all active:scale-95',
                    i === step ? 'border-cocoa bg-cocoa text-cream shadow-[0_3px_0_rgb(0_0_0/0.25)]' : done ? 'border-cocoa/30 bg-butter text-cocoa' : 'border-border bg-muted text-muted-foreground',
                  )}
                  aria-label={`مرحله ${toFa(i + 1)}: ${s.title}`}
                  aria-current={i === step ? 'step' : undefined}
                >
                  {done ? <Check className="size-4" aria-hidden /> : <s.icon className="size-4" aria-hidden />}
                  <span className={cn(i !== step && 'max-sm:sr-only')}>{s.title}</span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-l from-caramel via-candy to-butter transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-muted-foreground">مرحله {toFa(step + 1)} از {toFa(STEPS.length)}</p>
            <h2 className="font-display text-3xl md:text-4xl">{current.title}</h2>
          </div>
          <div className="flex gap-2">
            {undo && (
              <button type="button" onClick={() => { setDesign(undo); setUndo(null) }} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-2 text-xs font-bold">
                <Undo2 className="size-4" aria-hidden /> بازگردانی
              </button>
            )}
            {!isLast && (
              <button type="button" onClick={surprise} className="flex items-center gap-1.5 rounded-full bg-butter px-3 py-2 text-xs font-bold transition-transform hover:-translate-y-0.5">
                <Dices className="size-4" aria-hidden /> غافلگیرم کن
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 leading-7 text-muted-foreground">{current.hint}</p>

        <div className="mt-6 flex flex-col gap-6" key={step}>
          {current.groups.map((g) => (
            <fieldset key={g} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              {current.groups.length > 1 || MULTI.includes(g) ? <legend className="mb-3 text-sm font-bold">{GROUP_TITLE[g]}</legend> : null}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {byGroup(g).map((o) => {
                  const on = isSelected(o)
                  const p = priceLines(o)
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => pick(o)}
                      aria-pressed={on}
                      className={cn(
                        'relative flex flex-col items-stretch gap-2 rounded-3xl border-2 p-2.5 text-start transition-all active:translate-y-1 active:shadow-none',
                        on ? '-translate-y-1 border-cocoa bg-butter/50 shadow-[0_6px_0_0_var(--cocoa)]' : 'border-border bg-cream shadow-[0_4px_0_0_var(--border)] hover:-translate-y-0.5',
                        on && burst?.id === o.id && 'animate-pop',
                      )}
                    >
                      {burst?.id === o.id && <Burst key={burst.n} />}
                      <OptionThumb o={o} spongeImage={find(design.base)?.image} />
                      <span className="px-1.5 font-bold">{o.name}</span>
                      <span className="px-1.5 pb-1">
                        <span className="block text-sm font-medium">{p.main}</span>
                        {p.sub && <span className="block text-xs text-muted-foreground">{p.sub}</span>}
                        {o.note && <span className="block text-xs text-muted-foreground">{o.note}</span>}
                        {p.totalWith !== undefined && !on && <span className="mt-1 block text-xs text-muted-foreground">{g === 'base' ? 'با انتخاب‌های فعلی' : 'جمع کل'}: <Toman value={p.totalWith} /></span>}
                      </span>
                      {on && (
                        <span className="absolute end-4 top-4 flex size-6 items-center justify-center rounded-full bg-cocoa text-cream">
                          <Check className="size-4" aria-hidden />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}

          {current.kind === 'text' && (
            <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <label className="flex flex-col gap-2 text-sm font-bold">
                نوشته روی کیک
                <span className="relative block">
                  <input
                    value={design.message}
                    onChange={(e) => setDesign((d) => ({ ...d, message: cleanCakeMessage(e.target.value, CAKE_MESSAGE_MAX, false) }))}
                    maxLength={CAKE_MESSAGE_MAX * 2}
                    placeholder="مثلاً: سارا جان تولدت مبارک"
                    dir="auto"
                    aria-describedby="msg-count"
                    className="w-full rounded-2xl border-2 border-border bg-cream px-4 py-3 pe-16 font-normal outline-none focus:border-cocoa"
                  />
                  <span id="msg-count" className={cn('absolute end-4 top-1/2 -translate-y-1/2 text-xs tabular-nums', messageLen >= CAKE_MESSAGE_MAX ? 'font-bold text-destructive' : 'text-muted-foreground')}>
                    {toFa(messageLen)}/{toFa(CAKE_MESSAGE_MAX)}
                  </span>
                </span>
                <span className="text-xs font-normal text-muted-foreground">حداکثر {toFa(CAKE_MESSAGE_MAX)} نویسه؛ متن همان لحظه روی کیک نمایش داده می‌شود.</span>
              </label>
              <PhotoDropzone value={photo} onChange={setPhoto} />
            </div>
          )}

          {isLast && (
            <>
              <ul className="flex flex-wrap gap-2">
                {summary.map((s) => (
                  <li key={s} className="rounded-full bg-muted px-3 py-1 text-xs">{s}</li>
                ))}
              </ul>
              <CheckoutForm kind="custom" subtotal={total} design={photo ? { ...design, referenceId: photo.id } : design} />
            </>
          )}
        </div>

        <div className="mt-8 hidden justify-between gap-3 lg:flex">
          <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="flex items-center gap-2 rounded-full bg-muted px-5 py-3 font-bold disabled:opacity-40">
            <ArrowRight className="size-5" aria-hidden /> قبلی
          </button>
          {!isLast && (
            <button type="button" onClick={() => go(step + 1)} className="flex items-center gap-2 rounded-full bg-cocoa px-6 py-3 font-bold text-cream transition-transform hover:-translate-y-0.5">
              بعدی <ArrowLeft className="size-5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* نوار پایین موبایل: قیمت زنده + ناوبری */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-cream/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="rounded-full bg-muted p-3 disabled:opacity-40" aria-label="مرحلهٔ قبل">
            <ArrowRight className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[11px] text-muted-foreground">قیمت کیک</p>
            <p className="font-display text-xl tabular-nums"><Toman value={shownTotal} /></p>
          </div>
          {!isLast ? (
            <button type="button" onClick={() => go(step + 1)} className="flex items-center gap-1.5 rounded-full bg-cocoa px-5 py-3 font-bold text-cream">
              بعدی <ArrowLeft className="size-5" aria-hidden />
            </button>
          ) : (
            <span className="w-12" />
          )}
        </div>
      </div>

      {/* اعلان دستاورد */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-24 z-50 flex justify-center px-4">
        {toast && (
          <p className="animate-pop flex items-center gap-2 rounded-full bg-cocoa px-5 py-2.5 text-sm font-bold text-cream shadow-xl">
            <Trophy className="size-4 text-butter" aria-hidden /> {toast}
          </p>
        )}
      </div>
    </div>
  )
}
