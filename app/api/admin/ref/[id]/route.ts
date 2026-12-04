import { type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'
import { db } from '@/lib/db'
import { REFERENCE_ID_RE } from '@/lib/cake'

export const dynamic = 'force-dynamic'

/** نمایش عکس مدلِ مشتری؛ فقط برای مدیر واردشده (عکس مشتری عمومی نیست و کش مشترک نمی‌شود). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAccess(req, 'orders')
  if (guard.denied) return guard.denied
  const { id } = await params
  if (!REFERENCE_ID_RE.test(id)) return new Response('Not found', { status: 404 })
  try {
    const sql = await db()
    const rows = await sql`SELECT mime, b64 FROM reference_uploads WHERE id = ${id} LIMIT 1`
    const row = rows[0] as { mime: string; b64: string } | undefined
    if (!row) return new Response('Not found', { status: 404 })
    return new Response(Buffer.from(row.b64, 'base64'), {
      headers: {
        'Content-Type': row.mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Content-Disposition': 'inline',
      },
    })
  } catch (e) {
    console.error('[GET /api/admin/ref]', e)
    return new Response('Server error', { status: 500 })
  }
}
