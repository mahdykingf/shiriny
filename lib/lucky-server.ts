import { randomInt } from 'node:crypto'
import { db } from './db'
import { DEFAULT_WHEEL, cleanWheelConfig, type WheelConfig } from './lucky'
import { tehranToday } from './promo'
import { addDays, type Ymd } from './delivery'
import type { PromoCode } from './types'

type Sql = Awaited<ReturnType<typeof db>>

export async function loadWheelConfig(sql: Sql): Promise<WheelConfig> {
  const r = await sql`SELECT data FROM wheel_settings WHERE key = 'default' LIMIT 1`
  if (!r[0]) return DEFAULT_WHEEL
  const parsed = cleanWheelConfig(r[0].data)
  return parsed.ok ? parsed.config : DEFAULT_WHEEL
}

export async function saveWheelConfig(sql: Sql, config: WheelConfig) {
  await sql`INSERT INTO wheel_settings (key, data) VALUES ('default', ${JSON.stringify(config)}::jsonb) ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data`
}

// بدون 0/O و 1/I/L برای خوانایی
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const randomCode = () => 'W' + Array.from({ length: 7 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

/**
 * کد تخفیف اختصاصی برنده: یک‌بارمصرف، فقط برای همان شمارهٔ موبایل، با انقضا.
 * (کدها در جدول promo_codes ساخته می‌شوند و در «کدهای تخفیف» پنل هم دیده می‌شوند.)
 */
export async function createWinnerPromo(sql: Sql, o: { phone: string; kind: 'percent' | 'amount'; value: number; validityDays: number }) {
  const expiresAt = addDays(tehranToday() as Ymd, o.validityDays)
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = randomCode()
    const data: PromoCode = {
      code,
      kind: o.kind,
      value: o.value,
      minOrder: 0,
      maxDiscount: 0,
      maxUses: 1,
      used: 0,
      onePerPhone: true,
      appliesTo: 'all',
      expiresAt,
      active: true,
      note: 'گردونه شانس',
      phone: o.phone,
      createdAt: new Date().toISOString(),
    }
    const r = await sql`INSERT INTO promo_codes (code, data) VALUES (${code}, ${JSON.stringify(data)}::jsonb) ON CONFLICT DO NOTHING RETURNING code`
    if (r.length > 0) return { code, expiresAt }
  }
  throw new Error('promo code generation failed')
}
