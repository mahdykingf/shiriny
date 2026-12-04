import type { Metadata } from 'next'
import { LuckyHub } from '@/components/shayesteh/lucky-hub'

export const metadata: Metadata = {
  title: 'گردونه شانس و قرعه‌کشی زنده | شیرینی‌پزی شایسته',
  description: 'گردونه را بچرخانید و کد تخفیف ببرید؛ در قرعه‌کشی‌های زندهٔ شیرینی‌پزی شایسته شرکت کنید.',
}

export default function LotteryPage() {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream px-4 pt-28 pb-20 md:pt-32">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-balance text-center font-display text-4xl md:text-6xl">گردونه شانس و قرعه‌کشی زنده</h1>
        <p className="mx-auto mt-3 max-w-xl text-balance text-center leading-8 text-muted-foreground">
          هر روز یک شانس تازه برای شیرین‌تر شدن خریدتان. برای شرکت، با شمارهٔ موبایل ثبت‌نام کنید.
        </p>
        <LuckyHub />
      </div>
    </main>
  )
}
