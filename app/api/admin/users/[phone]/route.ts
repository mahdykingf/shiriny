import { NextResponse, type NextRequest } from 'next/server'
import { audit, requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { cleanPhone, isMobile } from '@/lib/customers-server'
import { walletBalance, walletLedger } from '@/lib/wallet-server'
import type { Order } from '@/lib/types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const DAY = 86_400_000

type Flag = { id: string; text: string }

/**
 * GET /api/admin/users/09123456789 — پروندهٔ مالی یک مشتری (نیازمند دسترسی «جزئیات مالی کاربر»):
 * مشخصات، موجودی کیف پول، خلاصهٔ پرداخت‌ها، همهٔ سفارش‌ها (پرداخت‌شده، لغو/ردشده، ...) و تراکنش‌های کیف پول،
 * به‌علاوهٔ «ناهمخوانی‌ها»: مواردی که حساب‌ها با هم نمی‌خوانند و نیاز به بررسی دستی دارند.
 * هر بار باز کردن این پرونده در گزارش فعالیت‌ها ثبت می‌شود.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ phone: string }> }) {
  const guard = await requireAccess(req, 'user_finance')
  if (guard.denied) return guard.denied
  try {
    const phone = cleanPhone((await params).phone)
    if (!isMobile(phone)) return NextResponse.json({ error: 'شماره نامعتبر است.' }, { status: 400, headers })
    const sql = await db()
    const cust = (await sql`SELECT phone, name, registered, created_at, last_seen_at, sms_consent, invite_code, invited_by FROM customers WHERE phone = ${phone} LIMIT 1`)[0]
    if (!cust) return NextResponse.json({ error: 'کاربر پیدا نشد.' }, { status: 404, headers })

    const [orderRows, balance, ledger, ledgerSum, moves] = await Promise.all([
      sql`SELECT data FROM orders WHERE phone = ${phone} ORDER BY created_at DESC LIMIT 200`,
      walletBalance(sql, phone),
      walletLedger(sql, phone, 100),
      sql`SELECT coalesce(sum(delta), 0)::bigint AS s FROM wallet_ledger WHERE phone = ${phone}`,
      sql`SELECT ref, reason FROM wallet_ledger WHERE phone = ${phone} AND reason IN ('order_refund', 'order_payment', 'order_payment_undo')`,
    ])
    const has = new Set((moves as { ref: string; reason: string }[]).map((m) => `${m.reason}:${m.ref}`))
    const now = Date.now()

    let paid = 0
    let refunded = 0
    let walletSpent = 0
    const byStatus: Record<string, number> = {}
    const orders = (orderRows.map((r) => r.data) as Order[]).map((o) => {
      const flags: Flag[] = []
      const walletUsed = o.walletUsed ?? 0
      const refundedToWallet = o.refundedToWallet ?? 0
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1
      paid += o.paidOnline
      refunded += refundedToWallet
      walletSpent += walletUsed

      if (o.status === 'rejected' && o.paidOnline > 0 && refundedToWallet === 0) flags.push({ id: 'no_refund', text: 'سفارش رد شده و پول پرداخت‌شده به کیف پول برنگشته (سفارش قدیمی؟ در صورت لزوم از تب کیف پول شارژ کنید)' })
      if (refundedToWallet > 0 && !has.has(`order_refund:${o.id}`)) flags.push({ id: 'refund_missing', text: 'بازگشت وجه ثبت شده ولی در دفتر کیف پول نیست' })
      if (walletUsed > 0 && !has.has(`order_payment:${o.id}`)) flags.push({ id: 'payment_missing', text: 'پرداخت از کیف پول ثبت شده ولی در دفتر کیف پول نیست' })
      if (o.status === 'pending' && now - new Date(o.createdAt).getTime() > 3 * DAY) flags.push({ id: 'stale', text: 'بیش از ۳ روز در انتظار تأیید' })
      if (o.status === 'shipped' && o.remaining > 0) flags.push({ id: 'unsettled', text: 'تحویل شده ولی مانده حساب تسویه نشده' })

      return {
        code: o.code,
        createdAt: o.createdAt,
        status: o.status,
        kind: o.kind,
        total: o.total,
        paidOnline: o.paidOnline,
        walletUsed,
        remaining: o.remaining,
        refundedToWallet,
        rejectReason: o.rejectReason ?? '',
        flags,
      }
    })

    const wallet: { balance: number; ledgerSum: number; flags: Flag[] } = { balance, ledgerSum: Number(ledgerSum[0]?.s ?? 0), flags: [] }
    if (wallet.balance !== wallet.ledgerSum) wallet.flags.push({ id: 'balance_mismatch', text: 'موجودی کیف پول با جمع تراکنش‌ها نمی‌خواند' })

    void audit(guard.actor, 'user_view', phone, String(cust.name), req)
    return NextResponse.json(
      {
        customer: {
          phone,
          name: String(cust.name),
          registered: Boolean(cust.registered),
          createdAt: new Date(cust.created_at as string).toISOString(),
          lastSeenAt: new Date(cust.last_seen_at as string).toISOString(),
          smsConsent: Boolean(cust.sms_consent),
          inviteCode: (cust.invite_code as string | null) ?? null,
          invitedBy: (cust.invited_by as string | null) ?? null,
        },
        summary: { orders: orders.length, byStatus, paid, refunded, net: paid - refunded, walletSpent, flagged: orders.filter((o) => o.flags.length > 0).length + wallet.flags.length },
        wallet,
        orders,
        ledger,
      },
      { headers },
    )
  } catch (e) {
    console.error('[GET /api/admin/users/[phone]]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
