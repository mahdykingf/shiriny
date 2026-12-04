import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_COOKIE } from '@/lib/auth'
import { actorFromToken } from '@/lib/access'
import { AdminPanel } from '@/components/shayesteh/admin-panel'

export const metadata: Metadata = {
  title: 'پنل مدیریت | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  // دفاع دوم (علاوه بر proxy.ts): خود صفحه هم نشست را روی سرور بررسی می‌کند
  const actor = await actorFromToken((await cookies()).get(ADMIN_COOKIE)?.value).catch(() => null)
  if (!actor) redirect('/admin/login')
  return <AdminPanel me={{ username: actor.username, name: actor.name, owner: actor.owner, role: actor.role, permissions: actor.permissions }} />
}
