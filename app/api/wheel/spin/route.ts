import { randomInt } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { crossSite, readJson } from '@/lib/http'
import { sessionMatches } from '@/lib/customer-session'
import { cleanPhone, getRegistered, isMobile } from '@/lib/customers-server'
import { createWinnerPromo, loadWheelConfig } from '@/lib/lucky-server'
import { pickWeighted, totalWeight, type WheelSpinResult } from '@/lib/lucky'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const err = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

/**
 * چرخاندن گردونه (یک‌بار برای هر شماره در هر دوره). body: { phone, check?: true }
 * check=true فقط وضعیت را می‌گوید (آیا قبلاً چرخانده؟) و چیزی نمی‌چرخاند.
 * نتیجه و کد تخفیف فقط سمت سرور تعیین می‌شود؛ کلاینت فقط انیمیشن نشان می‌دهد.
 * کد تخفیف فقط در همین پاسخ چرخش برمی‌گردد (برای جلوگیری از لو رفتن با دانستن شماره)، پس مرورگر آن را ذخیره می‌کند.
 */
export async function POST(req: NextRequest) {
  try {
    if (crossSite(req)) return err('bad_origin', 403)
    const ip = clientIp(req)
    if (await limited('wheel', ip, 40, 600)) return err('تعداد درخواست‌ها زیاد است؛ کمی بعد تلاش کنید.', 429)
    const body = (await readJson(req, 2_000)) as { phone?: unknown; check?: unknown } | null
    const phone = cleanPhone(body?.phone)
    if (!isMobile(phone)) return err('شماره موبایل نامعتبر است.')
    const sql = await db()
    const config = await loadWheelConfig(sql)
    const prev = await sql`SELECT prize_id, label FROM wheel_spins WHERE campaign = ${config.campaign} AND phone = ${phone} LIMIT 1`
    if (body?.check === true) return NextResponse.json({ active: config.active, spun: prev.length > 0, label: prev[0]?.label ?? null }, { headers })

    if (!config.active) return err('گردونه شانس در حال حاضر فعال نیست.', 409)
    // چرخاندن فقط برای صاحب نشستِ همان شماره (وگرنه هر کس با دانستن شماره می‌توانست شانس دیگران را مصرف و کد تخفیفشان را ببیند)
    if (!(await sessionMatches(req, phone))) return err('برای چرخاندن گردونه ابتدا وارد حساب خود شوید.', 401)
    if (await limited('wheel-phone', phone, 6, 600)) return err('تعداد تلاش‌ها زیاد است؛ کمی بعد تلاش کنید.', 429)
    const user = await getRegistered(sql, phone)
    if (!user) return err('برای چرخاندن گردونه ابتدا ثبت‌نام کنید.', 403)
    if (prev.length > 0) return err('شما در این دوره گردونه را چرخانده‌اید.', 409)

    const total = totalWeight(config.prizes)
    const index = pickWeighted(config.prizes, randomInt(total))
    const prize = config.prizes[index]

    // ابتدا ردیف چرخش (UNIQUE) تا دو درخواست هم‌زمان دو جایزه نگیرند
    const ins = await sql`
      INSERT INTO wheel_spins (campaign, phone, name, prize_id, label, kind)
      VALUES (${config.campaign}, ${phone}, ${user.name}, ${prize.id}, ${prize.label}, ${prize.kind})
      ON CONFLICT (campaign, phone) DO NOTHING RETURNING id`
    if (ins.length === 0) return err('شما در این دوره گردونه را چرخانده‌اید.', 409)

    let code: string | undefined
    let expiresAt: string | undefined
    if (prize.kind !== 'none') {
      try {
        const promo = await createWinnerPromo(sql, { phone, kind: prize.kind, value: prize.value, validityDays: config.validityDays })
        code = promo.code
        expiresAt = promo.expiresAt
        await sql`UPDATE wheel_spins SET promo_code = ${code} WHERE id = ${ins[0].id as number}`
      } catch (e) {
        await sql`DELETE FROM wheel_spins WHERE id = ${ins[0].id as number}`
        throw e
      }
    }
    const result: WheelSpinResult = { index, prizeId: prize.id, label: prize.label, kind: prize.kind, value: prize.value, code, expiresAt }
    return NextResponse.json(result, { headers })
  } catch (e) {
    console.error('[POST /api/wheel/spin]', e)
    return err('خطای سرور؛ دوباره تلاش کنید.', 500)
  }
}
