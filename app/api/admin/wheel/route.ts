import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { uid } from '@/lib/format'
import { cleanWheelConfig } from '@/lib/lucky'
import { loadWheelConfig, saveWheelConfig } from '@/lib/lucky-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'lucky')
  if (guard.denied) return guard.denied
  try {
    const sql = await db()
    const config = await loadWheelConfig(sql)
    const [spins, stats] = await Promise.all([
      sql`SELECT name, phone, label, kind, promo_code, created_at FROM wheel_spins WHERE campaign = ${config.campaign} ORDER BY created_at DESC LIMIT 100`,
      sql`SELECT prize_id, count(*)::int AS n FROM wheel_spins WHERE campaign = ${config.campaign} GROUP BY prize_id`,
    ])
    return NextResponse.json(
      {
        config,
        spins: spins.map((r) => ({ name: r.name, phone: r.phone, label: r.label, kind: r.kind, code: r.promo_code, at: r.created_at })),
        counts: Object.fromEntries(stats.map((r) => [r.prize_id as string, r.n as number])),
      },
      { headers },
    )
  } catch (e) {
    console.error('[GET /api/admin/wheel]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}

/** PUT: ذخیرهٔ تنظیمات. POST {action:'reset'}: شروع دورهٔ جدید (همه دوباره می‌توانند بچرخانند). */
export async function PUT(req: NextRequest) {
  const guard = await requireAccess(req, 'lucky')
  if (guard.denied) return guard.denied
  const body = await req.json().catch(() => null)
  const parsed = cleanWheelConfig(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers })
  try {
    const sql = await db()
    // campaign را کلاینت تعیین نمی‌کند؛ فقط «شروع دورهٔ جدید» آن را عوض می‌کند
    const current = await loadWheelConfig(sql)
    await saveWheelConfig(sql, { ...parsed.config, campaign: current.campaign })
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[PUT /api/admin/wheel]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireAccess(req, 'lucky')
  if (guard.denied) return guard.denied
  const body = (await req.json().catch(() => null)) as { action?: string } | null
  if (body?.action !== 'reset') return NextResponse.json({ error: 'bad_request' }, { status: 400, headers })
  try {
    const sql = await db()
    const current = await loadWheelConfig(sql)
    await saveWheelConfig(sql, { ...current, campaign: uid('c').replace(/[^\w-]/g, '').slice(0, 20) })
    return NextResponse.json({ ok: true }, { headers })
  } catch (e) {
    console.error('[POST /api/admin/wheel]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
