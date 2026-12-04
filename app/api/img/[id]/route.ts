import { type NextRequest } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** سرو تصاویر ذخیره‌شده؛ شناسه هش محتواست، پس برای همیشه قابل کش است. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[a-f0-9]{64}$/.test(id)) return new Response('Not found', { status: 404 })
  try {
    const sql = await db()
    const rows = await sql`SELECT mime, b64 FROM images WHERE id = ${id} LIMIT 1`
    const row = rows[0] as { mime: string; b64: string } | undefined
    if (!row) return new Response('Not found', { status: 404 })
    return new Response(Buffer.from(row.b64, 'base64'), {
      headers: {
        'Content-Type': row.mime,
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  } catch (e) {
    console.error('[GET /api/img]', e)
    return new Response('Server error', { status: 500 })
  }
}
