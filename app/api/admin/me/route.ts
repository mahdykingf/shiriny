import { NextResponse, type NextRequest } from 'next/server'
import { requireAccess } from '@/lib/access'

export const dynamic = 'force-dynamic'

/** هویت و دسترسی‌های همین نشست (برای نمایش تب‌های مجاز پنل). */
export async function GET(req: NextRequest) {
  const guard = await requireAccess(req)
  if (guard.denied) return guard.denied
  const { username, name, owner, role, permissions } = guard.actor
  return NextResponse.json({ username, name, owner, role, permissions }, { headers: { 'Cache-Control': 'no-store' } })
}
