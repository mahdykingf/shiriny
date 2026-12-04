// منطق خالص کد تخفیف (هم سرور و هم کلاینت)
import { normalizeDigits, toman } from './format'
import type { PromoCode } from './types'

export const PROMO_CODE_RE = /^[A-Z0-9]{3,20}$/

/** ورودی کاربر ⇒ حروف بزرگ لاتین و ارقام (ارقام فارسی/عربی تبدیل می‌شوند) */
export function normalizePromoCode(v: unknown): string {
  return normalizeDigits(typeof v === 'string' ? v : '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20)
}

/** امروز به وقت تهران: YYYY-MM-DD */
export function tehranToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(now)
}

/** مبلغ تخفیف روی جمع سفارش (هرگز بیشتر از جمع سفارش نیست) */
export function promoAmount(p: Pick<PromoCode, 'kind' | 'value' | 'maxDiscount'>, subtotal: number) {
  let d = p.kind === 'percent' ? Math.floor((subtotal * Math.min(100, p.value)) / 100) : p.value
  if (p.kind === 'percent' && p.maxDiscount > 0) d = Math.min(d, p.maxDiscount)
  return Math.max(0, Math.min(d, subtotal))
}

export type PromoContext = { subtotal: number; kind: 'standard' | 'custom'; now?: Date }

/** اعتبارسنجی قوانین ثابت کد؛ پیام فارسی یا null اگر معتبر است. (محدودیت «هر شماره یک‌بار» در دیتابیس بررسی می‌شود.) */
export function promoProblem(p: PromoCode | undefined, ctx: PromoContext): string | null {
  if (!p) return 'کد تخفیف معتبر نیست.'
  if (!p.active) return 'این کد تخفیف غیرفعال است.'
  if (p.expiresAt && tehranToday(ctx.now) > p.expiresAt) return 'مهلت استفاده از این کد تمام شده است.'
  if (p.maxUses > 0 && p.used >= p.maxUses) return 'ظرفیت استفاده از این کد تمام شده است.'
  if (p.appliesTo !== 'all' && p.appliesTo !== ctx.kind) return p.appliesTo === 'custom' ? 'این کد فقط برای کیک سفارشی استودیو است.' : 'این کد فقط برای سفارش‌های فروشگاه است.'
  if (p.minOrder > 0 && ctx.subtotal < p.minOrder) return `این کد برای سفارش‌های بالای ${toman(p.minOrder)} است.`
  return null
}

export function promoLabel(p: Pick<PromoCode, 'kind' | 'value'>) {
  return p.kind === 'percent' ? `${p.value}٪ تخفیف` : `${toman(p.value)} تخفیف`
}
