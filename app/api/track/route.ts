import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { normalizeTrackingCode } from '@/lib/codes'
import { normalizeDigits } from '@/lib/format'
import { backfillHandoverCodes } from '@/lib/orders-server'
import type { Order } from '@/lib/types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/**
 * پیگیری سفارش: همیشه «کد پیگیری + شمارهٔ موبایل» با هم لازم است.
 * body: { refs: {code, phone}[] (حداکثر ۱۰) }
 * ⚠️ عملیات «تسویه/پرداخت» (settle) حذف شده است: بدون درگاه واقعی، هر کس کد+موبایل را می‌دانست مانده را «پرداخت‌شده» می‌کرد.
 *    هر درخواستی با action دیگر از طریق این مسیر همیشه 403 می‌گیرد. پرداخت آنلاین بعداً باید فقط از مسیر تأیید درگاه ثبت شود.
 * اگر کد یا موبایل نخواند، پاسخ یکسان است (کد را نمی‌شود حدس زد/شمارش کرد).
 */
export async function POST(req: NextRequest) {
  try {
    if (await limited('track', clientIp(req), 40, 600)) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers })
    }
    const body = (await readJson(req, 4_000)) as { refs?: { code?: string; phone?: string }[]; action?: unknown } | null
    const refs = (Array.isArray(body?.refs) ? body.refs : []).slice(0, 10).flatMap((r) => {
      const code = normalizeTrackingCode(String(r?.code ?? ''))
      const phone = normalizeDigits(String(r?.phone ?? '')).replace(/\D/g, '')
      return code && /^09\d{9}$/.test(phone) ? [{ code, phone }] : []
    })
    if (body?.action !== undefined) return NextResponse.json({ error: 'payment_not_available' }, { status: 403, headers })
    if (refs.length === 0) return NextResponse.json({ orders: [] }, { headers })

    const sql = await db()
    const orders: Order[] = []
    await backfillHandoverCodes(sql).catch((e) => console.warn('[track] handover backfill failed', e))
    for (const { code, phone } of refs) {
      const rows = await sql`SELECT data FROM orders WHERE code = ${code} AND phone = ${phone} LIMIT 1`
      // نام و آدرس مشتری به مرورگر برنمی‌گردد؛ در پیگیری فقط «کد تحویل» نمایش داده می‌شود (شمارهٔ موبایل را خود مشتری وارد کرده است)
      if (rows[0]) {
        const o = rows[0].data as Order
        // کد تحویل فقط تا وقتی سفارش «آماده تحویل» است به مرورگر می‌رسد (بعد از تحویل/رد یا برگشت وضعیت، بی‌استفاده است)
        const { handoverCode, ...rest } = o
        orders.push({
          ...rest,
          ...(o.status === 'ready' && handoverCode ? { handoverCode } : {}),
          customer: { name: '', phone: o.customer.phone },
          delivery: { ...o.delivery, address: undefined },
        })
      }
    }
    return NextResponse.json({ orders }, { headers })
  } catch (e) {
    console.error('[POST /api/track]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
