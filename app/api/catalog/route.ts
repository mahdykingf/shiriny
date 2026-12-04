import { NextResponse } from 'next/server'
import { getCatalog } from '@/lib/db'

export const dynamic = 'force-dynamic'

// کش کوتاه روی CDN: هر منطقه حداکثر هر ~۵ ثانیه یک‌بار دیتابیس را می‌خواند، صرف‌نظر از تعداد بازدیدکننده.
// قیمت و موجودی نهایی هنگام ثبت سفارش دوباره از دیتابیس اعتبارسنجی می‌شود. پنل مدیر از /api/admin/catalog (بدون کش) می‌خواند.
export async function GET() {
  try {
    return NextResponse.json(await getCatalog(), {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=5, stale-while-revalidate=30' },
    })
  } catch (e) {
    console.error('[GET /api/catalog]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
