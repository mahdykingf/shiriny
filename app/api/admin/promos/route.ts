import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { PROMO_CODE_RE, normalizePromoCode } from '@/lib/promo'
import type { PromoCode } from '@/lib/types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

const int = (v: unknown, max = 1e10) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
const YMD = /^\d{4}-\d{2}-\d{2}$/

export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'promos')
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    const rows = await sql`SELECT data FROM promo_codes ORDER BY created_at DESC LIMIT 500`
    return NextResponse.json({ promos: rows.map((r) => r.data as PromoCode) }, { headers })
  } catch (e) {
    console.error('[GET /api/admin/promos]', e)
    return fail('server_error', 500)
  }
}

/** ساخت یا ویرایش؛ شمارندهٔ used و createdAt هرگز از ورودی خوانده نمی‌شوند */
export async function PUT(req: NextRequest) {
  const guard = await requireAccess(req, 'promos')
  if (guard.denied) return guard.denied
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return fail('bad_request')
  const code = normalizePromoCode(b.code)
  if (!PROMO_CODE_RE.test(code)) return fail('کد باید ۳ تا ۲۰ نویسهٔ لاتین/عدد باشد.')
  const kind = b.kind === 'amount' ? 'amount' : 'percent'
  const value = kind === 'percent' ? Math.min(100, int(b.value)) : int(b.value)
  if (value < 1) return fail('مقدار تخفیف باید بیشتر از صفر باشد.')
  const expiresAt = typeof b.expiresAt === 'string' && YMD.test(b.expiresAt) ? b.expiresAt : undefined
  const appliesTo = b.appliesTo === 'standard' || b.appliesTo === 'custom' ? b.appliesTo : 'all'
  try {
    const sql = await db()
    const cur = await sql`SELECT data FROM promo_codes WHERE code = ${code} LIMIT 1`
    const old = cur[0]?.data as PromoCode | undefined
    const promo: PromoCode = {
      code,
      kind,
      value,
      minOrder: int(b.minOrder),
      maxDiscount: kind === 'percent' ? int(b.maxDiscount) : 0,
      maxUses: int(b.maxUses, 1e7),
      used: old?.used ?? 0,
      onePerPhone: b.onePerPhone !== false,
      appliesTo,
      expiresAt,
      active: b.active !== false,
      note: typeof b.note === 'string' ? b.note.trim().slice(0, 120) || undefined : undefined,
      createdAt: old?.createdAt ?? new Date().toISOString(),
    }
    await sql`
      INSERT INTO promo_codes (code, data) VALUES (${code}, ${JSON.stringify(promo)}::jsonb)
      ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data || jsonb_build_object('used', coalesce((promo_codes.data->>'used')::int, 0), 'createdAt', promo_codes.data->>'createdAt')`
    const saved = await sql`SELECT data FROM promo_codes WHERE code = ${code} LIMIT 1`
    return NextResponse.json({ ok: true, promo: saved[0]?.data as PromoCode, created: !old }, { headers })
  } catch (e) {
    console.error('[PUT /api/admin/promos]', e)
    return fail('server_error', 500)
  }
}

export async function DELETE(req: NextRequest) {
  const guard = await requireAccess(req, 'promos')
  if (guard.denied) return guard.denied
  const b = (await req.json().catch(() => null)) as { code?: unknown } | null
  const code = normalizePromoCode(b?.code)
  if (!PROMO_CODE_RE.test(code)) return fail('bad_request')
  try {
    const sql = await db()
    await sql`DELETE FROM promo_codes WHERE code = ${code}`
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[DELETE /api/admin/promos]', e)
    return fail('server_error', 500)
  }
}
