import type { Metadata } from 'next'
import { Suspense } from 'react'
import { OrderTracker } from '@/components/shayesteh/order-tracker'

export const metadata: Metadata = {
  title: 'پیگیری سفارش و امتیازها | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}

export default function TrackPage() {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream pt-28 pb-20 md:pt-32">
      <h1 className="mb-8 text-center font-display text-4xl md:text-6xl">پیگیری سفارش</h1>
      <Suspense fallback={null}>
        <OrderTracker />
      </Suspense>
    </main>
  )
}
