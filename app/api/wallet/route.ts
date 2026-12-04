import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { customerPhone, renewCustomerSession } from '@/lib/customer-session'
import { ensureInviteCode } from '@/lib/customers-server'
import { walletBalance, walletLedger } from '@/lib/wallet-server'
import { INVITE_BONUS } from '@/lib/seed'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/** کیف پول مشتریِ واردشده: موجودی، کد دعوت، تعداد دعوت‌شده‌ها و آخرین تراکنش‌ها. بدون نشست ⇒ 401. */
export async function GET(req: NextRequest) {
  try {
    const phone = await customerPhone(req)
    if (!phone) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers })
    const sql = await db()
    const registered = await sql`SELECT 1 FROM customers WHERE phone = ${phone} AND registered LIMIT 1`
    if (registered.length === 0) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers })
    const [inviteCode, balance, ledger, invited] = await Promise.all([
      ensureInviteCode(sql, phone),
      walletBalance(sql, phone),
      walletLedger(sql, phone, 30),
      sql`SELECT count(*)::int AS n FROM customers WHERE invited_by = ${phone}`,
    ])
    const res = NextResponse.json({ balance, inviteCode, inviteBonus: INVITE_BONUS, invited: Number(invited[0]?.n ?? 0), ledger }, { headers })
    await renewCustomerSession(res, phone)
    return res
  } catch (e) {
    console.error('[GET /api/wallet]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
