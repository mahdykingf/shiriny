import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { getAnalytics, parseRange } from '@/lib/analytics-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store, max-age=0' }

/** GET /api/admin/analytics?days=7|30|90 — فقط مدیر (proxy.ts + requireAccess). */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req, 'analytics')
  if (guard.denied) return guard.denied
  try {
    return NextResponse.json(await getAnalytics(parseRange(req.nextUrl.searchParams.get('days'))), { headers })
  } catch (e) {
    console.error('[GET /api/admin/analytics]', e)
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers })
  }
}
