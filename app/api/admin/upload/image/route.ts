import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { storeWebpBuffer } from '@/lib/images'
import { REFERENCE_MAX_BYTES } from '@/lib/cake'
import { ImageConvertError, convertToWebp } from '@/lib/webp'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

/** ابعاد و کیفیت نسخهٔ ذخیره‌شدهٔ عکس محصول: ضلع بلندتر ≤ ۱۶۰۰ پیکسل، کیفیت شروع ۸۵، سقف حجم ۷۰۰ کیلوبایت */
const PRODUCT_IMAGE = { maxSide: 1600, maxBytes: 700_000, quality: 85 } as const

/**
 * آپلود عکس محصول در پنل مدیر (یک فایل در هر درخواست؛ پنل چند فایل را پشت‌سرهم می‌فرستد).
 * دفاع: نشست مدیر + دسترسی «محصولات» + هم‌مبدأ بودن (در requireAccess) ← سقف Content-Length ← multipart ← امضای واقعی فایل
 * (JPEG/PNG/WebP/GIF/AVIF؛ نه SVG) ← سقف پیکسل ← تبدیل خودکار به WebP باکیفیت با sharp (EXIF/GPS حذف می‌شود) ← ذخیره با شناسهٔ هش محتوا.
 * فایل ورودی هرگز همان‌طور که هست ذخیره نمی‌شود؛ همیشه نسخهٔ WebP بازسازی‌شده.
 * پاسخ: { url: '/api/img/<sha256>', width, height, bytes }
 */
export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'products')
  if (guard.denied) return guard.denied
  try {
    const declared = Number(req.headers.get('content-length') ?? 0)
    if (!declared || declared > REFERENCE_MAX_BYTES + 20_000) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) return fail('درخواست نامعتبر است.', 415)

    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File) || file.size === 0) return fail('فایلی ارسال نشد.', 400)
    if (file.size > REFERENCE_MAX_BYTES) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)

    let webp
    try {
      webp = await convertToWebp(Buffer.from(await file.arrayBuffer()), PRODUCT_IMAGE)
    } catch (e) {
      if (e instanceof ImageConvertError) return fail(e.message, e.status)
      throw e
    }
    const sql = await db()
    const url = await storeWebpBuffer(sql as never, webp.data)
    if (!url) return fail('ذخیرهٔ عکس انجام نشد؛ عکس دیگری امتحان کنید.', 422)
    return NextResponse.json({ url, width: webp.width, height: webp.height, bytes: webp.data.length }, { status: 201, headers })
  } catch (e) {
    console.error('[POST /api/admin/upload/image]', e)
    return fail('خطای سرور؛ دوباره تلاش کنید.', 500)
  }
}
