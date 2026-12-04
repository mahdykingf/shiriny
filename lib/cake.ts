// ثوابت و توابع مشترک کیک سفارشی (سمت کلاینت و سرور؛ بدون وابستگی به node)
import type { OptionGroup } from './types'

export const GROUP_LABEL: Record<OptionGroup, string> = {
  base: 'پایه',
  shape: 'شکل کیک',
  layers: 'طبقات',
  filling: 'فیلینگ',
  frosting: 'رویه',
  drip: 'دریپ',
  topping: 'تاپینگ',
  addon: 'لوازم جشن',
}

/** سقف کاراکتر نوشتهٔ روی کیک */
export const CAKE_MESSAGE_MAX = 22

/**
 * عکس مدل: انواع مجاز، سقف حجم فایل ارسالی (محدودیت بدنهٔ سرورلس ≈ ۴٫۵ مگابایت) و سقف ابعاد.
 * سرور هر عکس را به WebP باکیفیت تبدیل می‌کند؛ REFERENCE_STORE_MAX_BYTES سقف حجم نسخهٔ ذخیره‌شده است.
 */
export const REFERENCE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const
export const REFERENCE_MAX_BYTES = 4_000_000
export const REFERENCE_STORE_MAX_BYTES = 900_000
export const REFERENCE_STORE_MAX_SIDE = 1600
export const REFERENCE_MAX_SIDE = 8_000
export const REFERENCE_ID_RE = /^[a-f0-9]{32}$/

/**
 * پاک‌سازی نوشتهٔ کیک: نویسه‌های کنترلی، علامت‌های تغییر جهت متن (Bidi override که برای جعل نمایش استفاده می‌شود)
 * و نویسه‌های نامرئی حذف، فاصله‌های پشت‌سرهم یکی و طول محدود می‌شود. شمارش بر اساس نویسهٔ کامل (نه code unit) است.
 */
export function cleanCakeMessage(v: unknown, max = CAKE_MESSAGE_MAX, trim = true) {
  if (typeof v !== 'string') return ''
  const cleaned = v
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
  return Array.from(trim ? cleaned.trim() : cleaned.trimStart()).slice(0, max).join('')
}
