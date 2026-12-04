/**
 * تبدیل خودکار هر عکسی که مشتری آپلود می‌کند به WebP باکیفیت (سمت سرور، با sharp).
 * - فرمت ورودی از روی «امضای واقعی فایل» تشخیص داده می‌شود (نه نام/Content-Type).
 * - چرخش EXIF اعمال و همهٔ متادیتا (EXIF/GPS) حذف می‌شود.
 * - سقف تعداد پیکسل ورودی (محافظ در برابر «بمب رمزگشایی»)، تصویر متحرک فقط فریم اول.
 * ⚠️ فقط در کد سرور (route handler) import شود.
 */

export type ImageKind = 'jpeg' | 'png' | 'webp' | 'gif' | 'avif'

/** فرمت‌های ورودی مجاز (HEIC/TIFF/SVG عمداً نه: SVG می‌تواند اسکریپت داشته باشد). */
export const ACCEPTED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const

export class ImageConvertError extends Error {
  status: number
  constructor(message: string, status = 422) {
    super(message)
    this.status = status
  }
}

/** تشخیص نوع واقعی تصویر از روی magic bytes */
export function sniffImageKind(buf: Buffer): ImageKind | null {
  if (buf.length > 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg'
  if (buf.length > 30 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
  if (buf.length > 10 && (buf.subarray(0, 6).toString('latin1') === 'GIF87a' || buf.subarray(0, 6).toString('latin1') === 'GIF89a')) return 'gif'
  if (buf.length > 16 && buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('latin1')
    if (brand === 'avif' || brand === 'avis') return 'avif'
  }
  return null
}

export type WebpOptions = {
  /** ضلع بلندتر خروجی (پیکسل) — تصویر بزرگ‌تر کوچک می‌شود، کوچک‌تر هرگز بزرگ نمی‌شود */
  maxSide: number
  /** سقف حجم خروجی (بایت)؛ کیفیت و در صورت نیاز ابعاد کم می‌شود تا زیر سقف برود */
  maxBytes: number
  /** مربع‌کردن (برش مرکزی) برای عکس پروفایل */
  square?: boolean
  /** کیفیت شروع (پیش‌فرض ۸۲ = کیفیت بالا با حجم کم) */
  quality?: number
}

export type WebpResult = { data: Buffer; width: number; height: number; quality: number }

const MAX_INPUT_PIXELS = 50_000_000

/**
 * نوع «تابع sharp». `typeof import('sharp')` در تایپ‌های ESM فقط فضای‌نام ماژول است و قابل فراخوانی نیست (TS2349)؛
 * پس اگر ماژول `default` دارد همان را برمی‌داریم و در غیر این صورت (export =) خود ماژول را.
 */
type SharpModule = typeof import('sharp')
type SharpFactory = SharpModule extends { default: infer D } ? D : SharpModule

export async function convertToWebp(input: Buffer, o: WebpOptions): Promise<WebpResult> {
  const kind = sniffImageKind(input)
  if (!kind) throw new ImageConvertError('فقط عکس (JPG، PNG، WebP، GIF یا AVIF) پذیرفته می‌شود.', 415)

  let sharp: SharpFactory
  try {
    // sharp ≥ 0.35 تایپ ESM دارد (export default) و در CJS خودِ ماژول تابع است؛ هر دو حالت پوشش داده می‌شود.
    const mod = await import('sharp')
    sharp = ((mod as { default?: unknown }).default ?? mod) as SharpFactory
  } catch (e) {
    console.error('[webp] sharp بارگذاری نشد', e)
    throw new ImageConvertError('پردازش عکس در دسترس نیست؛ کمی بعد دوباره تلاش کنید.', 503)
  }

  const start = Math.min(95, Math.max(40, o.quality ?? 82))
  const qualities = [...new Set([start, 66, 50])].filter((q) => q <= start)
  let side = o.maxSide
  try {
    for (let shrink = 0; shrink < 3; shrink++) {
      const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', animated: false }).rotate()
      const sized = o.square
        ? base.resize(side, side, { fit: 'cover', position: 'centre' })
        : base.resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
      for (const q of qualities) {
        const out = await sized.clone().webp({ quality: q, effort: 4, smartSubsample: true }).toBuffer({ resolveWithObject: true })
        if (out.data.length <= o.maxBytes) return { data: out.data, width: out.info.width, height: out.info.height, quality: q }
      }
      side = Math.round(side * 0.8)
    }
  } catch (e) {
    if (e instanceof ImageConvertError) throw e
    throw new ImageConvertError('تصویر معتبر نیست یا قابل خواندن نیست؛ عکس دیگری انتخاب کنید.')
  }
  throw new ImageConvertError('حجم عکس پس از فشرده‌سازی هنوز زیاد است؛ عکس کوچک‌تری انتخاب کنید.', 413)
}
