/**
 * آدرس تصاویر قدیمی (/images/*.png|jpg|jpeg) که در دیتابیس ذخیره شده‌اند را به نسخهٔ WebP
 * جدید نگاشت می‌کند. بدین ترتیب لازم نیست ردیف‌های دیتابیس دستی اصلاح شوند.
 * تصاویر آپلودی (/api/img/...) و لینک‌های بیرونی دست‌نخورده می‌مانند.
 */
export function normalizeImageSrc<T extends string | undefined | null>(src: T): T {
  if (typeof src !== 'string') return src
  if (src.startsWith('/images/')) return src.replace(/\.(png|jpe?g)$/i, '.webp') as T
  return src
}
