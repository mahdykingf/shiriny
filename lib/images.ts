import { createHash } from 'node:crypto'

type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, unknown>[]>

const MAX_BYTES = 600_000
/** سقف حجم WebP تولیدشدهٔ گالری (بایت) */
export const MAX_WEBP_BYTES = 900_000
const DATA_URL = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/

/** امضای فایل (magic bytes) را بررسی می‌کند؛ به Content-Type ادعاشده اعتماد نمی‌کنیم. */
function sniff(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (buf.length > 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))) return 'image/gif'
  return null
}

/**
 * data-URL تصویر را (پس از اعتبارسنجی) در جدول images ذخیره و آدرس کوتاه /api/img/<hash> را برمی‌گرداند.
 * شناسه = SHA-256 محتوا ⇒ بدون تکرار و کاملاً immutable (قابل کش یک‌ساله در CDN).
 * اگر ورودی معتبر نباشد null برمی‌گرداند.
 */
export async function storeDataUrl(sql: Sql, dataUrl: string): Promise<string | null> {
  const m = DATA_URL.exec(dataUrl)
  if (!m) return null
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length === 0 || buf.length > MAX_BYTES) return null
  const mime = sniff(buf)
  if (!mime) return null
  const id = createHash('sha256').update(buf).digest('hex')
  await sql`INSERT INTO images (id, mime, b64) VALUES (${id}, ${mime}, ${buf.toString('base64')}) ON CONFLICT (id) DO NOTHING`
  return `/api/img/${id}`
}

/**
 * بافر WebP که «خود سرور» با sharp ساخته است (آپلود گالری محصول) را در جدول images ذخیره و آدرس کوتاه برمی‌گرداند.
 * شناسه = SHA-256 محتوا ⇒ آپلود دوبارهٔ همان عکس، ردیف تکراری نمی‌سازد و همان آدرس برمی‌گردد.
 * فقط WebP معتبر پذیرفته می‌شود (امضای RIFF/WEBP)؛ غیر از آن null.
 */
export async function storeWebpBuffer(sql: Sql, buf: Buffer): Promise<string | null> {
  if (buf.length === 0 || buf.length > MAX_WEBP_BYTES || sniff(buf) !== 'image/webp') return null
  const id = createHash('sha256').update(buf).digest('hex')
  await sql`INSERT INTO images (id, mime, b64) VALUES (${id}, 'image/webp', ${buf.toString('base64')}) ON CONFLICT (id) DO NOTHING`
  return `/api/img/${id}`
}
