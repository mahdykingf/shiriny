const faDigits = new Intl.NumberFormat('fa-IR')
// جداکننده سه‌رقمی استاندارد با ارقام لاتین: 1,560,000
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0, useGrouping: true })

// ایزوله‌ی جهتی (LRI … PDI): جلوی به‌هم‌ریختن ترتیب عدد/علامت منفی/«تومان» در متن راست‌به‌چپ را می‌گیرد
const LRI = '\u2066'
const PDI = '\u2069'

export function toFa(n: number | string) {
  if (typeof n === 'number') return faDigits.format(n)
  return n.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

/** عدد صحیح امن: NaN/Infinity/منفی‌صفر → 0، اعشار گرد می‌شود. */
function safeInt(n: number) {
  return Number.isFinite(n) ? Math.round(n) || 0 : 0
}

/** فقط عدد با جداکنندهٔ سه‌رقمی (بدون واحد): 1,560,000 — برای فیلدهای ورودی */
export function formatAmount(n: number) {
  return grouped.format(Math.max(0, safeInt(n)))
}

/** اجزای نمایش مبلغ: رقم‌های گروه‌بندی‌شده (لاتین) + اینکه علامت منفی لازم است یا نه. منبع واحد برای toman() و <Toman />. */
export function moneyParts(n: number, opts: { signed?: boolean } = {}) {
  const v = safeInt(n)
  const negative = Boolean(opts.signed) && v < 0
  return { negative, digits: grouped.format(negative ? -v : Math.max(0, v)) }
}

/**
 * مبلغ با واحد تومان و جداکنندهٔ سه‌رقمی: `1,560,000 تومان` (فقط متن ساده: برای aria-label، پیام خطا و ...).
 * برای نمایش در JSX از <Toman /> یا <MoneyText /> استفاده کنید تا با فونت JetBrains Mono رندر شود.
 * مقدار منفی (مثلاً تخفیف) با `signed: true` به‌صورت `−90,000 تومان` نشان داده می‌شود؛ بدون آن به ۰ می‌رسد.
 */
export function toman(n: number, opts: { signed?: boolean } = {}) {
  const { negative, digits } = moneyParts(n, opts)
  return `${LRI}${negative ? '\u2212' : ''}${digits}${PDI} تومان`
}

/** الگوی متنِ خروجی toman() داخل یک رشته (برای <MoneyText />) */
export const TOMAN_TEXT_RE = /\u2066(\u2212?[\d,]+)\u2069 تومان/g

export function persianDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', opts).format(new Date(iso))
}

export function uid(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 9)
}

/** تبدیل ارقام فارسی و عربی به انگلیسی */
export function normalizeDigits(s: string) {
  return s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
}

export function normalizePhone(s: string) {
  return normalizeDigits(s).replace(/[^\d]/g, '')
}

export function isValidMobile(s: string) {
  return /^09\d{9}$/.test(normalizePhone(s))
}
