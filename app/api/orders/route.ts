import { NextResponse, type NextRequest } from 'next/server'
import { OrderError, createOrder, parseOrderInput } from '@/lib/orders-server'
import { clientIp, limited } from '@/lib/rate-limit'
import { crossSite, readJson } from '@/lib/http'
import { invalidateCatalogCache } from '@/lib/db'
import { customerPhone } from '@/lib/customer-session'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

export async function POST(req: NextRequest) {
  try {
    // سقف IP عمداً سخاوتمند است: روی اینترنت موبایل (CGNAT) ده‌ها مشتری یک IP مشترک دارند و نباید به‌خاطر هم مسدود شوند.
    // محافظ اصلی تکرار سفارش، سقف «به‌ازای شمارهٔ موبایل» است.
    if (crossSite(req)) return NextResponse.json({ error: 'bad_origin' }, { status: 403, headers })
    const tooMany = NextResponse.json({ error: 'تعداد درخواست‌ها زیاد است؛ چند دقیقه بعد دوباره تلاش کنید.' }, { status: 429, headers })
    if (await limited('order', clientIp(req), 40, 600)) return tooMany
    const input = parseOrderInput(await readJson(req))
    if (await limited('order-phone', input.customer.phone, 5, 600)) return tooMany
    // پرداخت از کیف پول فقط برای مشتریِ واردشده (کوکی نشست) و فقط از کیف پولِ همان شماره
    if (input.paymentMethod === 'wallet' && (await customerPhone(req)) !== input.customer.phone) {
      return NextResponse.json({ error: 'برای استفاده از کیف پول ابتدا وارد حساب خود شوید.' }, { status: 401, headers })
    }
    const order = await createOrder(input)
    invalidateCatalogCache()
    // این لاگ در لاگ سرور دیده می‌شود (journalctl -u shayesteh) (کد و مبلغ؛ بدون اطلاعات شخصی)
    console.log(`[order] created code=${order.code} kind=${order.kind} total=${order.total} pay=${order.paymentMethod ?? '-'}`)
    return NextResponse.json({ order }, { status: 201, headers })
  } catch (e) {
    if (e instanceof OrderError) {
      console.warn(`[order] rejected: ${e.message}`)
      return NextResponse.json({ error: e.message }, { status: e.status, headers })
    }
    console.error('[order] failed', e)
    return NextResponse.json({ error: 'خطای سرور؛ لطفاً دوباره تلاش کنید.' }, { status: 500, headers })
  }
}
