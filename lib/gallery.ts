// گالری چندتصویری محصولات (توابع خالص؛ هم سرور، هم پنل مدیر و هم ویترین از همین‌جا استفاده می‌کنند)
// بدون import: تا مستقیم با node --test (tests/gallery.test.mjs) اجرا شود.

/** سقف کل عکس‌های یک محصول (عکس اصلی + گالری) */
export const MAX_PRODUCT_IMAGES = 10

/**
 * تصویر پیش‌فرض قدیمی (کیک صورتی تولد با توت‌فرنگی) که پیش‌تر خودکار روی محصولات می‌نشست.
 * فایل آن از پروژه حذف شده و هیچ‌جا نباید دوباره به‌عنوان کاور/گالری هیچ محصولی ذخیره یا نمایش داده شود؛
 * (مسیر نسبی، آدرس کامل و پسوندهای png/jpg قدیمی را هم می‌گیرد).
 */
const REMOVED_DEFAULT_IMAGE = /(?:^|\/)images\/cake-strawberry\.(?:webp|png|jpe?g)(?:[?#].*)?$/i
export const isRemovedDefaultImage = (src: unknown): boolean => typeof src === 'string' && REMOVED_DEFAULT_IMAGE.test(src.trim())

const uniq = (list: unknown[]): string[] => {
  const out: string[] = []
  for (const x of list) if (typeof x === 'string' && x.trim() !== '' && !isRemovedDefaultImage(x) && !out.includes(x)) out.push(x)
  return out
}

/**
 * فهرست کامل عکس‌های محصول به ترتیب نمایش؛ عکس اول همان «کاور» (product.image) است.
 * محصولات قدیمی که gallery ندارند یک عکس دارند، و محصولاتی که قبلاً برای «چرخش ۳۶۰°» عکس اضافه داشتند، همان عکس‌ها به‌ترتیب بعد از کاور می‌آیند.
 * محصول بدون عکس ⇒ آرایهٔ خالی (هیچ تصویر پیش‌فرضی جایگزین نمی‌شود؛ رابط، طرح خنثی «بدون تصویر» را نشان می‌دهد).
 */
export function productImages(p: { image?: unknown; gallery?: unknown }): string[] {
  return uniq([p.image, ...(Array.isArray(p.gallery) ? p.gallery : [])]).slice(0, MAX_PRODUCT_IMAGES)
}

/**
 * فهرست مرتب‌شده را به فیلدهای ذخیره‌شده برمی‌گرداند: اولین عکس = image، بقیه = gallery.
 * فهرست خالی ⇒ image = '' (یعنی «بدون تصویر»)؛ هرگز عکس پیش‌فرض/دسته جایگزین نمی‌شود.
 */
export function splitImages(list: string[]): { image: string; gallery?: string[] } {
  const clean = uniq(list).slice(0, MAX_PRODUCT_IMAGES)
  if (clean.length === 0) return { image: '' }
  const [image, ...rest] = clean
  return rest.length > 0 ? { image, gallery: rest } : { image }
}

/** جابه‌جایی یک عکس به جایگاه دیگر (ترتیب نمایش). اندیس نامعتبر ⇒ بدون تغییر. */
export function moveImage(list: string[], from: number, to: number): string[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return list
  const next = list.slice()
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/** عکس انتخاب‌شده را «کاور» می‌کند (می‌رود اول؛ ترتیب بقیه حفظ می‌شود). */
export function makeCover(list: string[], index: number): string[] {
  return moveImage(list, index, 0)
}

/** حذف یک عکس (حتی آخرین عکس؛ آن‌وقت محصول «بدون تصویر» می‌شود). اندیس نامعتبر ⇒ بدون تغییر. */
export function removeImage(list: string[], index: number): string[] {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return list
  return list.filter((_, i) => i !== index)
}

/** افزودن عکس‌های جدید به انتهای فهرست؛ تکراری‌ها و مازاد بر سقف نادیده گرفته و شمارش می‌شوند. */
export function addImages(list: string[], urls: string[]): { list: string[]; added: number; duplicates: number; overflow: number } {
  const next = uniq(list)
  let added = 0
  let duplicates = 0
  let overflow = 0
  for (const u of urls) {
    if (typeof u !== 'string' || u.trim() === '' || isRemovedDefaultImage(u)) continue
    if (next.includes(u)) duplicates++
    else if (next.length >= MAX_PRODUCT_IMAGES) overflow++
    else {
      next.push(u)
      added++
    }
  }
  return { list: next, added, duplicates, overflow }
}

/**
 * عکس‌های یک محصول را پاک‌سازی می‌کند (حذف تصویر پیش‌فرض قدیمی، تکراری و خالی؛ سقف تعداد) و فیلدهای ذخیره‌شده را برمی‌گرداند.
 * اگر کاور حذف شود، عکس بعدی گالری کاور می‌شود؛ اگر هیچ عکسی نماند image = '' و gallery حذف می‌شود.
 */
export function withCleanImages<T extends { image?: unknown; gallery?: unknown }>(p: T): T {
  const { image, gallery } = splitImages(productImages(p))
  const { gallery: _old, ...rest } = p
  return (gallery ? { ...rest, image, gallery } : { ...rest, image }) as T
}
