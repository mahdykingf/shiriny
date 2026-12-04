import { db } from './db'
import { OrderError } from './orders-server'
import { promoAmount, promoProblem } from './promo'
import type { PromoCode } from './types'

type Sql = Awaited<ReturnType<typeof db>>

export async function getPromo(sql: Sql, code: string) {
  const r = await sql`SELECT data FROM promo_codes WHERE code = ${code} LIMIT 1`
  return r[0]?.data as PromoCode | undefined
}

/** بررسی بدون مصرف (برای پیش‌نمایش در تسویه و پیش از ساخت سفارش) */
export async function evaluatePromo(sql: Sql, code: string, ctx: { subtotal: number; kind: 'standard' | 'custom'; phone: string }) {
  const promo = await getPromo(sql, code)
  const problem = promoProblem(promo, ctx)
  if (problem || !promo) throw new OrderError(problem ?? 'کد تخفیف معتبر نیست.')
  // کدهای گردونه شانس فقط برای شمارهٔ برنده معتبرند
  if (promo.phone) {
    if (!ctx.phone) throw new OrderError('این کد اختصاصی است؛ ابتدا شمارهٔ موبایل خود را وارد کنید.')
    if (promo.phone !== ctx.phone) throw new OrderError('این کد برای شمارهٔ موبایل دیگری صادر شده است.')
  }
  if (promo.onePerPhone && ctx.phone) {
    const used = await sql`SELECT 1 FROM promo_redemptions WHERE code = ${code} AND phone_key = ${ctx.phone} LIMIT 1`
    if (used.length > 0) throw new OrderError('شما قبلاً از این کد تخفیف استفاده کرده‌اید.')
  }
  const discount = promoAmount(promo, ctx.subtotal)
  if (discount <= 0) throw new OrderError('این کد برای این سفارش تخفیفی ندارد.')
  return { promo, discount }
}

/** مصرف اتمیک یک بار از ظرفیت کد + ثبت در دفتر؛ اگر ظرفیت تمام شده یا شماره قبلاً استفاده کرده خطا می‌دهد */
export async function claimPromo(sql: Sql, promo: PromoCode, orderId: string, phone: string) {
  const bumped = await sql`
    UPDATE promo_codes
    SET data = jsonb_set(data, '{used}', to_jsonb(coalesce((data->>'used')::int, 0) + 1))
    WHERE code = ${promo.code}
      AND (data->>'active')::boolean
      AND ((data->>'maxUses')::int = 0 OR coalesce((data->>'used')::int, 0) < (data->>'maxUses')::int)
    RETURNING code`
  if (bumped.length === 0) throw new OrderError('ظرفیت استفاده از این کد تمام شده است.')
  const key = promo.onePerPhone ? phone : orderId
  const ins = await sql`INSERT INTO promo_redemptions (code, phone_key, order_id) VALUES (${promo.code}, ${key}, ${orderId}) ON CONFLICT DO NOTHING RETURNING order_id`
  if (ins.length === 0) {
    await sql`UPDATE promo_codes SET data = jsonb_set(data, '{used}', to_jsonb(greatest(0, coalesce((data->>'used')::int, 0) - 1))) WHERE code = ${promo.code}`
    throw new OrderError('شما قبلاً از این کد تخفیف استفاده کرده‌اید.')
  }
}

/** بازگرداندن مصرف (شکست ثبت سفارش یا ردشدن سفارش)؛ فقط یک‌بار به‌ازای هر سفارش اثر دارد */
export async function releasePromo(sql: Sql, code: string | undefined, orderId: string) {
  if (!code) return
  try {
    const del = await sql`DELETE FROM promo_redemptions WHERE code = ${code} AND order_id = ${orderId} RETURNING order_id`
    if (del.length > 0) {
      await sql`UPDATE promo_codes SET data = jsonb_set(data, '{used}', to_jsonb(greatest(0, coalesce((data->>'used')::int, 0) - 1))) WHERE code = ${code}`
    }
  } catch (e) {
    console.warn('[promo] release failed', e)
  }
}
