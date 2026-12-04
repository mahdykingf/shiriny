import { NextResponse, type NextRequest } from 'next/server'
import { clearCustomerSession } from '@/lib/customer-session'

export const dynamic = 'force-dynamic'

/** خروج از حساب: کوکی نشست مشتری هم پاک می‌شود (قبلاً فقط حالت مرورگر پاک می‌شد و کوکی ۳۰ روز می‌ماند). */
export async function POST(req: NextRequest) {
  const o = req.headers.get('origin')
  if (o && o !== req.nextUrl.origin) return NextResponse.json({ error: 'bad_origin' }, { status: 403 })
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  clearCustomerSession(res)
  return res
}
