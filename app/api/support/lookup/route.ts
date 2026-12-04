import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { clientIp, limited } from '@/lib/rate-limit'
import { readJson } from '@/lib/http'
import { normalizeTicketCode } from '@/lib/support'
import { cleanPhone, isMobile } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/** پیگیری تیکت قدیمی با «کد تیکت + موبایل». در هر خطا پاسخ یکسان است تا کدها قابل حدس‌زدن نباشند. */
export async function POST(req: NextRequest) {
  try {
    if (await limited('support_lookup', clientIp(req), 15, 600)) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers })
    const b = (await readJson(req, 1_000)) as { code?: unknown; phone?: unknown } | null
    const code = normalizeTicketCode(String(b?.code ?? ''))
    const phone = cleanPhone(b?.phone)
    if (!code || !isMobile(phone)) return NextResponse.json({ error: 'not_found' }, { status: 404, headers })
    const sql = await db()
    const rows = (await sql`SELECT id, code FROM support_tickets WHERE code = ${code} AND phone = ${phone} LIMIT 1`) as { id: string; code: string }[]
    if (!rows[0]) return NextResponse.json({ error: 'not_found' }, { status: 404, headers })
    return NextResponse.json({ id: rows[0].id, code: rows[0].code }, { headers })
  } catch (e) {
    console.error('[POST /api/support/lookup]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
