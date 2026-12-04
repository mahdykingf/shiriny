import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { OrderError } from '@/lib/orders-server'
import { evaluatePromo } from '@/lib/promo-server'
import { normalizePromoCode, promoLabel } from '@/lib/promo'
import { normalizeDigits } from '@/lib/format'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/**
 * پیش‌نمایش کد تخفیف در تسویه (بدون مصرف).
 * body: { code, subtotal, kind: 'standard' | 'custom', phone? }
 * پاسخ: { ok: true, code, discount, label } | { ok: false, message }
 */
export async function POST(req: NextRequest) {
  try {
    // جلوگیری از حدس‌زدن کدها
    if (await limited('promo', clientIp(req), 20, 600)) {
      return NextResponse.json({ ok: false, message: 'تعداد تلاش‌ها زیاد است؛ چند دقیقه بعد دوباره امتحان کنید.' }, { status: 429, headers })
    }
    const body = (await readJson(req)) as { code?: unknown; subtotal?: unknown; kind?: unknown; phone?: unknown } | null
    const code = normalizePromoCode(body?.code)
    const subtotal = Math.floor(Number(body?.subtotal) || 0)
    const kind = body?.kind === 'custom' ? 'custom' : 'standard'
    const phone = normalizeDigits(typeof body?.phone === 'string' ? body.phone : '').replace(/\D/g, '')
    if (code.length < 3) return NextResponse.json({ ok: false, message: 'کد تخفیف را وارد کنید.' }, { headers })
    const sql = await db()
    const { promo, discount } = await evaluatePromo(sql, code, { subtotal, kind, phone: /^09\d{9}$/.test(phone) ? phone : '' })
    return NextResponse.json({ ok: true, code: promo.code, discount, label: promoLabel(promo) }, { headers })
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ ok: false, message: e.message }, { headers })
    console.error('[promo] validate failed', e)
    return NextResponse.json({ ok: false, message: 'بررسی کد انجام نشد؛ دوباره تلاش کنید.' }, { status: 500, headers })
  }
}
