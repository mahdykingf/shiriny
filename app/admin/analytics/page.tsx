import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE } from '@/lib/auth'
import { actorFromToken, can } from '@/lib/access'
import { AnalyticsDashboard } from '@/components/shayesteh/analytics-dashboard'

export const metadata: Metadata = {
  title: 'داشبورد تحلیلی | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'

export default async function AdminAnalyticsPage() {
  // دفاع دوم (علاوه بر proxy.ts)
  const actor = await actorFromToken((await cookies()).get(ADMIN_COOKIE)?.value).catch(() => null)
  if (!actor) redirect('/admin/login')
  if (!can(actor, 'analytics')) redirect('/admin')
  return <AnalyticsDashboard />
}
