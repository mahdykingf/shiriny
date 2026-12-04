import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { maskName, maskPhone, type LotteryPublic } from '@/lib/lucky'

export const dynamic = 'force-dynamic'

/**
 * وضعیت زندهٔ قرعه‌کشی برای همهٔ بینندگان (نظرسنجی ۱ تا ۳ ثانیه‌ای از مرورگر).
 * برندهٔ انتخاب‌شده تا «زمان افشا» (reveal_at) هرگز در پاسخ نیست؛ پس کسی با باز کردن Network زودتر نمی‌فهمد.
 * کش ۱ ثانیه‌ای CDN: هزار بیننده ⇒ حدود یک کوئری در ثانیه.
 */
export async function GET() {
  try {
    const sql = await db()
    const [cur, hist] = await Promise.all([
      sql`SELECT id, title, prize, status, drawn_at, reveal_at, winner_name, winner_phone,
                 now() AS db_now, (reveal_at IS NOT NULL AND now() >= reveal_at) AS revealed
          FROM lottery_draws WHERE status <> 'cancelled' ORDER BY created_at DESC LIMIT 1`,
      sql`SELECT id, title, prize, winner_name, reveal_at FROM lottery_draws
          WHERE status = 'drawn' AND reveal_at <= now() ORDER BY reveal_at DESC LIMIT 6`,
    ])
    const d = cur[0]
    let draw: LotteryPublic['draw'] = null
    let serverNow = new Date().toISOString()
    if (d) {
      serverNow = new Date(d.db_now as string).toISOString()
      const [cnt, sample] = await Promise.all([
        sql`SELECT count(*)::int AS n FROM lottery_entries WHERE draw_id = ${d.id as string}`,
        sql`SELECT name FROM lottery_entries WHERE draw_id = ${d.id as string} ORDER BY random() LIMIT 24`,
      ])
      draw = {
        id: d.id as string,
        title: d.title as string,
        prize: d.prize as string,
        status: d.status as 'open' | 'drawn',
        entries: (cnt[0]?.n as number) ?? 0,
        drawnAt: d.drawn_at ? new Date(d.drawn_at as string).toISOString() : undefined,
        revealAt: d.reveal_at ? new Date(d.reveal_at as string).toISOString() : undefined,
        winner: d.revealed ? { name: maskName(d.winner_name as string), phone: maskPhone(d.winner_phone as string) } : undefined,
        sample: sample.map((r) => maskName(r.name as string)),
      }
    }
    // برندهٔ قرعه‌ای که هنوز افشا نشده در تاریخچه نمی‌آید (شرط reveal_at <= now())
    const history = hist
      .filter((h) => h.id !== d?.id || d?.revealed)
      .map((h) => ({ id: h.id as string, title: h.title as string, prize: h.prize as string, winner: maskName(h.winner_name as string), at: new Date(h.reveal_at as string).toISOString() }))
    return NextResponse.json({ serverNow, draw, history } satisfies LotteryPublic, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=1, stale-while-revalidate=2' } })
  } catch (e) {
    console.error('[GET /api/lottery]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
