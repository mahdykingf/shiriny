import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { REFERENCE_MAX_BYTES, REFERENCE_STORE_MAX_BYTES, REFERENCE_STORE_MAX_SIDE } from '@/lib/cake'
import { ImageConvertError, convertToWebp } from '@/lib/webp'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

/**
 * آپلود عکس مدل کیک (عمومی، با محدودیت نرخ).
 * لایه‌های دفاعی: سقف Content-Length ← محدودیت نرخ ← multipart ← سقف حجم واقعی ← امضای فایل (JPEG/PNG/WebP/GIF/AVIF)
 * ← سقف پیکسل ← تبدیل خودکار به WebP باکیفیت (sharp؛ متادیتا حذف می‌شود) ← شناسهٔ تصادفی ← ذخیره در جدولی که فقط مدیر می‌تواند بخواند.
 * فایل ورودی هرگز همان‌طور که هست ذخیره نمی‌شود؛ همیشه نسخهٔ WebP بازسازی‌شده ذخیره می‌شود.
 */
export async function POST(req: NextRequest) {
  try {
    // استودیوی کیک سفارشی «بزودی» است: آپلود عکس مدل هم بسته است (فضای ذخیره‌سازی بی‌دلیل پر نشود)
    if (!CUSTOM_CAKE_ENABLED) return fail('ساخت کیک سفارشی بزودی فعال می‌شود.', 403)
    const declared = Number(req.headers.get('content-length') ?? 0)
    if (!declared || declared > REFERENCE_MAX_BYTES + 20_000) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) return fail('درخواست نامعتبر است.', 415)
    if (await limited('upload', clientIp(req), 10, 600)) return fail('تعداد آپلودها زیاد است؛ چند دقیقه بعد دوباره تلاش کنید.', 429)

    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File) || file.size === 0) return fail('فایلی ارسال نشد.', 400)
    if (file.size > REFERENCE_MAX_BYTES) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)

    const buf = Buffer.from(await file.arrayBuffer())
    let webp
    try {
      webp = await convertToWebp(buf, { maxSide: REFERENCE_STORE_MAX_SIDE, maxBytes: REFERENCE_STORE_MAX_BYTES })
    } catch (e) {
      if (e instanceof ImageConvertError) return fail(e.message, e.status)
      throw e
    }

    const id = crypto.randomUUID().replace(/-/g, '')
    const sql = await db()
    await sql`INSERT INTO reference_uploads (id, mime, b64) VALUES (${id}, 'image/webp', ${webp.data.toString('base64')})`
    // پاک‌سازی گاه‌به‌گاه عکس‌هایی که هرگز به سفارشی وصل نشدند
    if (Math.random() < 0.05) await sql`DELETE FROM reference_uploads WHERE order_id IS NULL AND created_at < now() - interval '2 days'`
    return NextResponse.json({ id }, { status: 201, headers })
  } catch (e) {
    console.error('[POST /api/upload/reference]', e)
    return fail('خطای سرور؛ لطفاً دوباره تلاش کنید.', 500)
  }
}
