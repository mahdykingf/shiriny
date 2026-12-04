// منطق خالص قرعه‌کشی و گردونه شانس (بدون دیتابیس؛ قابل‌تست و مشترک بین سرور و مرورگر)

export type WheelKind = 'none' | 'percent' | 'amount'

export type WheelPrize = {
  id: string
  label: string
  kind: WheelKind
  /** percent: ۱ تا ۵۰ ؛ amount: تومان ؛ none: ۰ */
  value: number
  /** وزن شانس (عدد صحیح ≥ ۰). احتمال = وزن ÷ جمع وزن‌ها */
  weight: number
  color: string
}

export type WheelConfig = {
  active: boolean
  title: string
  /** شناسهٔ دوره؛ با «شروع دورهٔ جدید» عوض می‌شود و همه دوباره می‌توانند بچرخانند */
  campaign: string
  /** مدت اعتبار کد تخفیف برندگان (روز) */
  validityDays: number
  prizes: WheelPrize[]
}

export const WHEEL_MIN_PRIZES = 2
export const WHEEL_MAX_PRIZES = 12

export const DEFAULT_WHEEL: WheelConfig = {
  active: false,
  title: 'گردونه شانس شایسته',
  campaign: 'c1',
  validityDays: 14,
  prizes: [
    { id: 'p1', label: '۵٪ تخفیف', kind: 'percent', value: 5, weight: 30, color: '#f7b6cc' },
    { id: 'p2', label: 'پوچ؛ دفعهٔ بعد', kind: 'none', value: 0, weight: 25, color: '#e9d8c4' },
    { id: 'p3', label: '۱۰٪ تخفیف', kind: 'percent', value: 10, weight: 15, color: '#ffd37a' },
    { id: 'p4', label: '۳۰ هزار تومان تخفیف', kind: 'amount', value: 30000, weight: 20, color: '#9be3cf' },
    { id: 'p5', label: '۲۰٪ تخفیف', kind: 'percent', value: 20, weight: 5, color: '#c7b3ff' },
    { id: 'p6', label: '۵۰ هزار تومان تخفیف', kind: 'amount', value: 50000, weight: 5, color: '#ff9f80' },
  ],
}

const ID_RE = /^[\w-]{1,24}$/
const COLOR_RE = /^#[0-9a-fA-F]{6}$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const int = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)))

/** اعتبارسنجی و پاک‌سازی تنظیمات گردونه؛ در صورت نامعتبر بودن پیام فارسی برمی‌گرداند */
export function cleanWheelConfig(raw: unknown): { ok: true; config: WheelConfig } | { ok: false; error: string } {
  if (!isObj(raw)) return { ok: false, error: 'تنظیمات نامعتبر است.' }
  const list = Array.isArray(raw.prizes) ? raw.prizes : []
  if (list.length < WHEEL_MIN_PRIZES || list.length > WHEEL_MAX_PRIZES) return { ok: false, error: `تعداد جایزه‌ها باید بین ${WHEEL_MIN_PRIZES} و ${WHEEL_MAX_PRIZES} باشد.` }
  const seen = new Set<string>()
  const prizes: WheelPrize[] = []
  for (const p of list) {
    if (!isObj(p)) return { ok: false, error: 'یکی از جایزه‌ها نامعتبر است.' }
    const id = str(p.id, 24)
    const label = str(p.label, 40)
    const kind: WheelKind = p.kind === 'percent' || p.kind === 'amount' ? p.kind : 'none'
    if (!ID_RE.test(id) || seen.has(id)) return { ok: false, error: 'شناسهٔ جایزه تکراری یا نامعتبر است.' }
    if (!label) return { ok: false, error: 'عنوان هر جایزه الزامی است.' }
    const value = kind === 'percent' ? int(p.value, 1, 50) : kind === 'amount' ? int(p.value, 1000, 10_000_000) : 0
    seen.add(id)
    prizes.push({ id, label, kind, value, weight: int(p.weight, 0, 1000), color: typeof p.color === 'string' && COLOR_RE.test(p.color) ? p.color : '#e9d8c4' })
  }
  if (prizes.every((p) => p.weight === 0)) return { ok: false, error: 'حداقل یک جایزه باید وزن شانس بیشتر از صفر داشته باشد.' }
  const campaign = str(raw.campaign, 24)
  return {
    ok: true,
    config: {
      active: raw.active === true,
      title: str(raw.title, 60) || DEFAULT_WHEEL.title,
      campaign: ID_RE.test(campaign) ? campaign : DEFAULT_WHEEL.campaign,
      validityDays: int(raw.validityDays, 1, 365),
      prizes,
    },
  }
}

/** انتخاب جایزه با وزن. n باید عدد صحیح یکنواخت در بازهٔ [0, جمع وزن‌ها) باشد (از crypto.randomInt سمت سرور). */
export function pickWeighted(prizes: WheelPrize[], n: number): number {
  let acc = 0
  for (let i = 0; i < prizes.length; i++) {
    acc += prizes[i].weight
    if (n < acc) return i
  }
  return prizes.findIndex((p) => p.weight > 0)
}

export const totalWeight = (prizes: WheelPrize[]) => prizes.reduce((s, p) => s + p.weight, 0)

/** ۰۹۱۲۳۴۵۶۷۸۹ ← ۰۹۱۲***۶۷۸۹ */
export function maskPhone(phone: string) {
  return phone.length >= 8 ? `${phone.slice(0, 4)}***${phone.slice(-4)}` : '***'
}

/** «علی رضایی» ← «علی ر.» (برای نمایش عمومی برندگان) */
export function maskName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'کاربر'
  if (parts.length === 1) return parts[0]
  return `${parts[0]} ${Array.from(parts[parts.length - 1])[0]}.`
}

export const REVEAL_SECONDS_DEFAULT = 12

/* ───────── انواع پاسخ APIهای عمومی ───────── */
export type LotteryPublic = {
  serverNow: string
  draw: null | {
    id: string
    title: string
    prize: string
    status: 'open' | 'drawn'
    entries: number
    drawnAt?: string
    revealAt?: string
    /** فقط بعد از زمان افشا پر می‌شود (قبل از آن سرور برنده را نشان نمی‌دهد) */
    winner?: { name: string; phone: string }
    sample: string[]
  }
  history: { id: string; title: string; prize: string; winner: string; at: string }[]
}

export type WheelPublic = {
  active: boolean
  title: string
  campaign: string
  validityDays: number
  prizes: { id: string; label: string; color: string; kind: WheelKind; value: number }[]
  recent: { name: string; label: string; at: string }[]
  totalSpins: number
}

export type WheelSpinResult = {
  index: number
  prizeId: string
  label: string
  kind: WheelKind
  value: number
  code?: string
  expiresAt?: string
}
