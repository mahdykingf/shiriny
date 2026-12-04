import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * بررسی سلامت (برای مانیتورینگ و عیب‌یابی). اطلاعات حساس برنمی‌گرداند.
 * commit نشان می‌دهد کدام نسخه روی دامنه زنده است؛ اگر این آدرس ۴۰۴ بدهد، نسخهٔ قدیمی هنوز منتشر است.
 */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  const commit = process.env.APP_VERSION ?? 'local'
  try {
    const sql = await db()
    await sql`SELECT 1`
    return NextResponse.json({ ok: true, db: true, commit }, { headers })
  } catch (e) {
    console.error('[health] db check failed', e)
    return NextResponse.json({ ok: false, db: false, commit }, { status: 503, headers })
  }
}
