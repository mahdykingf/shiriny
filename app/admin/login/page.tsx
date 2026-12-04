import type { Metadata } from 'next'
import { AdminLogin } from '@/components/shayesteh/admin-login'

export const metadata: Metadata = {
  title: 'ورود مدیران | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}

export default function AdminLoginPage() {
  return <AdminLogin />
}
