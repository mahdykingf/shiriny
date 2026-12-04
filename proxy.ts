import { NextResponse, type NextRequest } from 'next/server'
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/auth'

/**
 * لایهٔ اول محافظت از پنل مدیریت (Next.js 16: proxy.ts جایگزین middleware.ts است).
 * بدون نشست معتبر: صفحات → /admin/login ، APIها → 401.
 * توجه: هر API مدیر باز هم خودش requireAdmin() را صدا می‌زند (دفاع چندلایه).
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  const isPublic = pathname === '/admin/login' || pathname === '/api/admin/login' || pathname === '/api/admin/logout'
  if (isPublic) return NextResponse.next()

  const user = await verifySessionToken(req.cookies.get(ADMIN_COOKIE)?.value).catch(() => null)
  if (user) return NextResponse.next()

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }
  const url = req.nextUrl.clone()
  url.pathname = '/admin/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
}
