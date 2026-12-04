import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { customerPhone, renewCustomerSession } from '@/lib/customer-session'
import { walletBalance } from '@/lib/wallet-server'
import { computeBadges } from '@/lib/badges'
import { isAvatarIcon, type MyAvatar } from '@/lib/avatar'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/**
 * پروفایل مشتریِ واردشده (فقط از کوکی نشست؛ هیچ شمارهٔ دیگری قابل درخواست نیست):
 * نام، آواتار، شهر، تعداد سفارش و جمع خرید (سفارش‌های ردنشده)، موجودی کیف پول و نشان‌ها. بدون نشست ⇒ 401.
 */
export async function GET(req: NextRequest) {
  try {
    const phone = await customerPhone(req)
    if (!phone) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers })
    const sql = await db()
    const [cust, ord, inv, balance] = await Promise.all([
      sql`SELECT c.name, c.city, c.avatar_icon, c.created_at, (a.phone IS NOT NULL) AS has_photo, coalesce(extract(epoch FROM a.updated_at), 0)::bigint AS photo_v
          FROM customers c LEFT JOIN customer_avatars a ON a.phone = c.phone
          WHERE c.phone = ${phone} AND c.registered LIMIT 1`,
      sql`SELECT count(*)::int AS n,
                 coalesce(sum((data->>'total')::bigint), 0)::bigint AS spent,
                 (count(*) FILTER (WHERE data->>'kind' = 'custom'))::int AS custom
          FROM orders WHERE phone = ${phone} AND status <> 'rejected'`,
      sql`SELECT count(*)::int AS n FROM customers WHERE invited_by = ${phone}`,
      walletBalance(sql, phone),
    ])
    const c = cust[0]
    if (!c) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers })
    const stats = {
      orders: Number(ord[0]?.n ?? 0),
      spent: Number(ord[0]?.spent ?? 0),
      customOrders: Number(ord[0]?.custom ?? 0),
      invited: Number(inv[0]?.n ?? 0),
    }
    const avatar: MyAvatar = c.has_photo ? { kind: 'photo', v: Number(c.photo_v) } : isAvatarIcon(c.avatar_icon) ? { kind: 'icon', icon: c.avatar_icon } : null
    const res = NextResponse.json(
      { name: String(c.name), phone, city: (c.city as string | null) ?? null, avatar, stats, walletBalance: balance, badges: computeBadges(stats) },
      { headers },
    )
    await renewCustomerSession(res, phone)
    return res
  } catch (e) {
    console.error('[GET /api/me]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
