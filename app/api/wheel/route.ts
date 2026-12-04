import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadWheelConfig } from '@/lib/lucky-server'
import { maskName, type WheelPublic } from '@/lib/lucky'

export const dynamic = 'force-dynamic'

/** پیکربندی عمومی گردونه (بدون وزن شانس‌ها) + فهرست زندهٔ برندگان اخیر. کش ۲ ثانیه‌ای CDN. */
export async function GET() {
  try {
    const sql = await db()
    const config = await loadWheelConfig(sql)
    const [recent, total] = await Promise.all([
      sql`SELECT name, label, created_at FROM wheel_spins WHERE campaign = ${config.campaign} AND kind <> 'none' ORDER BY created_at DESC LIMIT 12`,
      sql`SELECT count(*)::int AS n FROM wheel_spins WHERE campaign = ${config.campaign}`,
    ])
    const body: WheelPublic = {
      active: config.active,
      title: config.title,
      campaign: config.campaign,
      validityDays: config.validityDays,
      prizes: config.prizes.map(({ id, label, color, kind, value }) => ({ id, label, color, kind, value })),
      recent: recent.map((r) => ({ name: maskName(r.name as string), label: r.label as string, at: new Date(r.created_at as string).toISOString() })),
      totalSpins: (total[0]?.n as number) ?? 0,
    }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=2, stale-while-revalidate=5' } })
  } catch (e) {
    console.error('[GET /api/wheel]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
