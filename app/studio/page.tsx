import type { Metadata } from 'next'
import { CakeStudio } from '@/components/shayesteh/cake-studio'
import { StudioComingSoon } from '@/components/shayesteh/studio-coming-soon'
import { DEPOSIT_PERCENT } from '@/lib/seed'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

export const metadata: Metadata = CUSTOM_CAKE_ENABLED
  ? {
      title: 'استودیوی ساخت کیک | شیرینی‌پزی شایسته',
      description: `کیک تولد دلخواهت را مرحله به مرحله طراحی کن، پیش‌نمایش زنده ببین و با بیعانهٔ ${DEPOSIT_PERCENT} درصدی سفارش بده.`,
    }
  : {
      title: 'ساخت کیک سفارشی؛ بزودی | شیرینی‌پزی شایسته',
      description: 'بخش ساخت کیک سفارشی بزودی فعال می‌شود. تا آن موقع کیک‌های آمادهٔ ویترین و شیرینی‌های تازهٔ شایسته را ببینید.',
    }

export default function StudioPage() {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream pt-28 pb-20 md:pt-32">
      <div className="mx-auto mb-8 max-w-6xl px-4 text-center">
        <h1 className="text-balance font-display text-4xl md:text-6xl">استودیوی ساخت کیک شایسته</h1>
        <p className="mt-3 text-muted-foreground">{CUSTOM_CAKE_ENABLED ? 'هر انتخاب شما همان لحظه روی کیک نمایش داده می‌شود.' : 'کیک سفارشی؛ بزودی'}</p>
      </div>
      {CUSTOM_CAKE_ENABLED ? <CakeStudio /> : <StudioComingSoon />}
    </main>
  )
}
