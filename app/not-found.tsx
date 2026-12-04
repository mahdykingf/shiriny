import type { Metadata } from 'next'
import Link from 'next/link'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

export const metadata: Metadata = {
  title: 'صفحه پیدا نشد | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <main className="flex min-h-app flex-col items-center justify-center gap-4 bg-cream px-4 pt-24 text-center">
      <p className="font-display text-7xl text-cocoa" aria-hidden>۴۰۴</p>
      <h1 className="font-display text-3xl">این صفحه پیدا نشد</h1>
      <p className="max-w-md text-muted-foreground">شاید آدرس اشتباه باشد یا صفحه جابه‌جا شده باشد. از اینجا به شیرینی‌های تازه برگردید.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/" className="rounded-full bg-cocoa px-6 py-3 font-bold text-cream">صفحه اصلی</Link>
        <Link href={CUSTOM_CAKE_ENABLED ? '/studio' : '/#vitrine'} className="rounded-full border-2 border-cocoa px-6 py-3 font-bold text-cocoa">{CUSTOM_CAKE_ENABLED ? 'استودیوی کیک' : 'ویترین کیک‌ها'}</Link>
      </div>
    </main>
  )
}
