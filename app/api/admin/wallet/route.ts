import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { cleanPhone, isMobile } from '@/lib/customers-server'
import { readJson } from '@/lib/http'
import { walletApply, walletBalance, walletLedger } from '@/lib/wallet-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const MAX_ADJUST = 50_000_000
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

/**
 * GET ?q=متن   → جست‌وجوی مشتری با شماره (پیشوند) یا نام + موجودی (بدون q: بیشترین موجودی‌ها) + جمع کل بدهی کیف پول‌ها
 * GET ?phone=  → موجودی و تراکنش‌های یک مشتری
 * POST { phone, op: 'add' | 'deduct', amount, note? } → افزایش/کاهش موجودی (در دفتر ثبت می‌شود؛ کاهش بیش از موجودی رد می‌شود)
 */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, ['user_finance', 'wallet'])
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    const phoneParam = req.nextUrl.searchParams.get('phone')
    if (phoneParam !== null) {
      const phone = cleanPhone(phoneParam)
      if (!isMobile(phone)) return fail('شماره نامعتبر است.', 400)
      const [balance, ledger] = await Promise.all([walletBalance(sql, phone), walletLedger(sql, phone, 50)])
      return NextResponse.json({ balance, ledger }, { headers })
    }
    const raw = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 60)
    const digits = cleanPhone(raw)
    const like = (s: string) => s.replace(/[\\%_]/g, (m) => '\\' + m)
    const rows = raw
      ? await sql`
          SELECT c.phone, c.name, c.registered, coalesce(w.balance, 0)::bigint AS balance
          FROM customers c LEFT JOIN wallets w ON w.phone = c.phone
          WHERE (${digits.length >= 3 ? digits : null}::text IS NOT NULL AND c.phone LIKE ${like(digits) + '%'})
             OR c.name ILIKE ${'%' + like(raw) + '%'}
          ORDER BY coalesce(w.balance, 0) DESC, c.last_seen_at DESC LIMIT 30`
      : await sql`
          SELECT c.phone, c.name, c.registered, coalesce(w.balance, 0)::bigint AS balance
          FROM customers c LEFT JOIN wallets w ON w.phone = c.phone
          ORDER BY coalesce(w.balance, 0) DESC, c.last_seen_at DESC LIMIT 30`
    const total = await sql`SELECT coalesce(sum(balance), 0)::bigint AS t FROM wallets`
    return NextResponse.json(
      { customers: rows.map((r) => ({ phone: String(r.phone), name: String(r.name), registered: Boolean(r.registered), balance: Number(r.balance) })), totalBalance: Number(total[0]?.t ?? 0) },
      { headers },
    )
  } catch (e) {
    console.error('[GET /api/admin/wallet]', e)
    return fail('server_error', 500)
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'wallet')
  if (guard.denied) return guard.denied
  try {
    const body = (await readJson(req, 2_000)) as { phone?: unknown; op?: unknown; amount?: unknown; note?: unknown } | null
    const phone = cleanPhone(body?.phone)
    if (!isMobile(phone)) return fail('شماره موبایل نامعتبر است.', 400)
    const amount = Math.floor(Number(body?.amount))
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_ADJUST) return fail('مبلغ باید عددی مثبت (حداکثر ۵۰ میلیون تومان) باشد.', 400)
    if (body?.op !== 'add' && body?.op !== 'deduct') return fail('عملیات نامعتبر است.', 400)
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 200) : ''

    const sql = await db()
    const known = await sql`SELECT 1 FROM customers WHERE phone = ${phone} LIMIT 1`
    if (known.length === 0) return fail('مشتری‌ای با این شماره پیدا نشد (باید حداقل یک‌بار ثبت‌نام یا خرید کرده باشد).', 404)

    const r = await walletApply(sql, {
      phone,
      delta: body.op === 'add' ? amount : -amount,
      reason: 'admin_adjust',
      ref: 'adj_' + crypto.randomUUID(),
      note,
      by: guard.actor.username,
    })
    if (!r.applied) return fail('موجودی کیف پول برای این کاهش کافی نیست.', 409)
    void audit(guard.actor, body.op === 'add' ? 'wallet_add' : 'wallet_deduct', phone, `${amount} تومان | ${note}`, req)
    return NextResponse.json({ balance: r.balance, ledger: await walletLedger(sql, phone, 50) }, { headers })
  } catch (e) {
    console.error('[POST /api/admin/wallet]', e)
    return fail('server_error', 500)
  }
}
