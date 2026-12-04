import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthFlow } from '@/components/shayesteh/auth-flow'

export const metadata: Metadata = {
  title: 'ورود و ثبت‌نام | شیرینی‌پزی شایسته',
  description: 'با شماره موبایل وارد شوید یا ثبت‌نام کنید و ۲۰ امتیاز هدیه بگیرید.',
  robots: { index: false, follow: false },
}

export default function LoginPage() {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream px-4 pt-28 pb-20 md:pt-32">
      <AuthFlow />
      <p className="mt-6 text-center text-sm">
        بدون ثبت‌نام سفارش داده‌اید؟{' '}
        <Link href="/track" className="font-bold underline underline-offset-4">پیگیری سفارش با کد پیگیری</Link>
      </p>
    </main>
  )
}
