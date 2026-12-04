import { db } from './db'

type Sql = Awaited<ReturnType<typeof db>>

export type WalletReason = 'admin_adjust' | 'invite_bonus' | 'order_payment' | 'order_payment_undo' | 'order_refund'

export type LedgerRow = { id: number; delta: number; reason: string; ref: string; note: string; balanceAfter: number; createdAt: string }

export async function walletBalance(sql: Sql, phone: string): Promise<number> {
  const r = await sql`SELECT balance::bigint AS b FROM wallets WHERE phone = ${phone} LIMIT 1`
  return Number(r[0]?.b ?? 0)
}

/**
 * افزایش/کاهش اتمیک موجودی کیف پول (delta مثبت = شارژ، منفی = برداشت).
 *  - ردیف کیف پول با FOR UPDATE قفل می‌شود؛ پس دو برداشت هم‌زمان هرگز موجودی را منفی نمی‌کنند.
 *  - دفتر و موجودی در «یک» دستور SQL تغییر می‌کنند؛ یا هر دو اتفاق می‌افتند یا هیچ‌کدام.
 *  - (phone, reason, ref) یکتاست: ارسال دوبارهٔ همان تراکنش اثری ندارد و applied=false برمی‌گردد.
 *  - برداشتِ بیش از موجودی هم applied=false است (balance همان موجودی فعلی است).
 */
export async function walletApply(
  sql: Sql,
  a: { phone: string; delta: number; reason: WalletReason; ref: string; note?: string; by?: string },
): Promise<{ applied: boolean; balance: number }> {
  if (!Number.isSafeInteger(a.delta) || a.delta === 0) throw new Error('wallet: delta must be a non-zero integer')
  await sql`INSERT INTO wallets (phone) VALUES (${a.phone}) ON CONFLICT DO NOTHING`
  const r = await sql`
    WITH w AS (
      SELECT phone, balance FROM wallets WHERE phone = ${a.phone}::text FOR UPDATE
    ),
    led AS (
      INSERT INTO wallet_ledger (phone, delta, reason, ref, note, by_admin, balance_after)
      SELECT w.phone, ${a.delta}::bigint, ${a.reason}::text, ${a.ref}::text, ${a.note ?? ''}::text, ${a.by ?? null}::text, w.balance + ${a.delta}::bigint
      FROM w
      WHERE w.balance + ${a.delta}::bigint >= 0
      ON CONFLICT (phone, reason, ref) DO NOTHING
      RETURNING id
    ),
    upd AS (
      UPDATE wallets SET balance = balance + ${a.delta}::bigint, updated_at = now()
      WHERE phone = ${a.phone}::text AND EXISTS (SELECT 1 FROM led)
      RETURNING balance
    )
    SELECT (SELECT count(*) FROM led)::int AS applied,
           coalesce((SELECT balance FROM upd), (SELECT balance FROM w), 0)::bigint AS balance`
  return { applied: Number(r[0]?.applied ?? 0) > 0, balance: Number(r[0]?.balance ?? 0) }
}

export async function walletLedger(sql: Sql, phone: string, limit = 30): Promise<LedgerRow[]> {
  const rows = await sql`
    SELECT id, delta::bigint AS delta, reason, ref, note, balance_after::bigint AS balance_after, created_at
    FROM wallet_ledger WHERE phone = ${phone} ORDER BY id DESC LIMIT ${Math.min(100, Math.max(1, limit))}::int`
  return rows.map((r) => ({
    id: Number(r.id),
    delta: Number(r.delta),
    reason: String(r.reason),
    ref: String(r.ref),
    note: String(r.note ?? ''),
    balanceAfter: Number(r.balance_after),
    createdAt: new Date(r.created_at as string).toISOString(),
  }))
}
