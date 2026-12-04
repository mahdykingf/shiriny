import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { customerPhone } from '@/lib/customer-session'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { REFERENCE_MAX_BYTES } from '@/lib/cake'
import { AVATAR_MAX_BYTES, AVATAR_SIDE, isAvatarIcon } from '@/lib/avatar'
import { ImageConvertError, convertToWebp } from '@/lib/webp'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

/** درخواست‌های تغییردهنده باید هم‌مبدأ باشند (دفاع در عمق در کنار SameSite=Lax) */
const crossOrigin = (req: NextRequest) => {
  const o = req.headers.get('origin')
  return Boolean(o && o !== req.nextUrl.origin)
}

/** عکس پروفایل خودِ کاربر (WebP). عکس هیچ‌کس دیگری از این مسیر خوانده نمی‌شود. */
export async function GET(req: NextRequest) {
  const phone = await customerPhone(req)
  if (!phone) return new Response('Unauthorized', { status: 401 })
  try {
    const sql = await db()
    const r = await sql`SELECT b64 FROM customer_avatars WHERE phone = ${phone} LIMIT 1`
    if (!r[0]) return new Response('Not found', { status: 404 })
    return new Response(Buffer.from(r[0].b64 as string, 'base64'), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  } catch (e) {
    console.error('[GET /api/me/avatar]', e)
    return new Response('Server error', { status: 500 })
  }
}

/** آپلود عکس پروفایل (هر فرمتی) ⇒ مربع ۳۸۴ پیکسل WebP باکیفیت */
export async function POST(req: NextRequest) {
  try {
    if (crossOrigin(req)) return fail('bad_origin', 403)
    const phone = await customerPhone(req)
    if (!phone) return fail('unauthorized', 401)
    const declared = Number(req.headers.get('content-length') ?? 0)
    if (!declared || declared > REFERENCE_MAX_BYTES + 20_000) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) return fail('درخواست نامعتبر است.', 415)
    if ((await limited('avatar', phone, 10, 3600)) || (await limited('avatar-ip', clientIp(req), 30, 3600))) return fail('تعداد تغییرها زیاد است؛ بعداً تلاش کنید.', 429)

    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File) || file.size === 0) return fail('فایلی ارسال نشد.', 400)
    if (file.size > REFERENCE_MAX_BYTES) return fail('حجم فایل بیش از حد مجاز است (حداکثر ۴ مگابایت).', 413)

    let webp
    try {
      webp = await convertToWebp(Buffer.from(await file.arrayBuffer()), { maxSide: AVATAR_SIDE, maxBytes: AVATAR_MAX_BYTES, square: true })
    } catch (e) {
      if (e instanceof ImageConvertError) return fail(e.message, e.status)
      throw e
    }

    const sql = await db()
    const registered = await sql`SELECT 1 FROM customers WHERE phone = ${phone} AND registered LIMIT 1`
    if (registered.length === 0) return fail('unauthorized', 401)
    const r = await sql`
      INSERT INTO customer_avatars (phone, mime, b64) VALUES (${phone}, 'image/webp', ${webp.data.toString('base64')})
      ON CONFLICT (phone) DO UPDATE SET b64 = EXCLUDED.b64, mime = 'image/webp', updated_at = now()
      RETURNING (extract(epoch FROM updated_at))::bigint AS v`
    await sql`UPDATE customers SET avatar_icon = NULL WHERE phone = ${phone}`
    return NextResponse.json({ avatar: { kind: 'photo', v: Number(r[0]?.v ?? 0) } }, { status: 201, headers })
  } catch (e) {
    console.error('[POST /api/me/avatar]', e)
    return fail('خطای سرور؛ لطفاً دوباره تلاش کنید.', 500)
  }
}

/** انتخاب یکی از آیکون‌های اختصاصی سایت: PUT { icon } (عکس آپلودی قبلی حذف می‌شود) */
export async function PUT(req: NextRequest) {
  try {
    if (crossOrigin(req)) return fail('bad_origin', 403)
    const phone = await customerPhone(req)
    if (!phone) return fail('unauthorized', 401)
    const b = (await readJson(req, 500)) as { icon?: unknown } | null
    if (!isAvatarIcon(b?.icon)) return fail('آیکون نامعتبر است.', 400)
    const sql = await db()
    const r = await sql`UPDATE customers SET avatar_icon = ${b.icon} WHERE phone = ${phone} AND registered RETURNING phone`
    if (r.length === 0) return fail('unauthorized', 401)
    await sql`DELETE FROM customer_avatars WHERE phone = ${phone}`
    return NextResponse.json({ avatar: { kind: 'icon', icon: b.icon } }, { headers })
  } catch (e) {
    console.error('[PUT /api/me/avatar]', e)
    return fail('خطای سرور؛ لطفاً دوباره تلاش کنید.', 500)
  }
}

/** حذف عکس/آیکون ⇒ بازگشت به حرف اول نام */
export async function DELETE(req: NextRequest) {
  try {
    if (crossOrigin(req)) return fail('bad_origin', 403)
    const phone = await customerPhone(req)
    if (!phone) return fail('unauthorized', 401)
    const sql = await db()
    await sql`UPDATE customers SET avatar_icon = NULL WHERE phone = ${phone}`
    await sql`DELETE FROM customer_avatars WHERE phone = ${phone}`
    return NextResponse.json({ avatar: null }, { headers })
  } catch (e) {
    console.error('[DELETE /api/me/avatar]', e)
    return fail('خطای سرور؛ لطفاً دوباره تلاش کنید.', 500)
  }
}
