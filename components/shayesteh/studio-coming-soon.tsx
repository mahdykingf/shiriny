import Link from 'next/link'
import { ArrowLeft, Cake, Clock, Sparkles, Wand2 } from 'lucide-react'

/**
 * وضعیت «بزودی» برای استودیوی کیک سفارشی (وقتی CUSTOM_CAKE_ENABLED خاموش است).
 * هیچ فرم سفارش، دکمهٔ ثبت یا درخواست آپلودی در این صفحه وجود ندارد؛ کاربر فقط به ویترین و فروشگاه هدایت می‌شود.
 */
export function StudioComingSoon() {
  return (
    <section aria-labelledby="studio-soon-title" className="mx-auto max-w-3xl px-4">
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-butter/70 via-cream to-peach/60 p-8 text-center soft-shadow ring-1 ring-cocoa/10 md:p-14">
        <Sparkles aria-hidden className="absolute start-6 top-6 size-6 animate-float text-caramel/70" />
        <Sparkles aria-hidden className="absolute end-8 bottom-10 size-5 animate-float-slow text-caramel/60" />
        <span aria-hidden className="absolute -end-10 -top-10 size-40 rounded-full bg-white/50 blur-2xl" />

        <span className="relative mx-auto flex size-20 items-center justify-center rounded-[1.75rem] bg-cocoa text-cream shadow-lg">
          <Cake className="size-10" aria-hidden />
          <span className="absolute -bottom-2 -end-2 flex size-9 items-center justify-center rounded-full bg-butter text-cocoa ring-4 ring-cream">
            <Wand2 className="size-4" aria-hidden />
          </span>
        </span>

        <p className="relative mt-6 inline-flex items-center gap-2 rounded-full bg-cocoa px-4 py-1.5 text-sm font-bold text-cream" data-testid="studio-soon-badge">
          <Clock className="size-4" aria-hidden /> بزودی
        </p>
        <h2 id="studio-soon-title" className="relative mt-4 text-balance font-display text-3xl leading-tight md:text-5xl">
          بخش ساخت کیک سفارشی بزودی فعال می‌شود
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-pretty leading-8 text-muted-foreground">
          در حال آماده‌سازی استودیویی هستیم که بتوانید کیک رویایی‌تان را قدم‌به‌قدم طراحی کنید. تا آن موقع، کیک‌های آمادهٔ ویترین و شیرینی‌های تازهٔ امروز را ببینید و سفارش دهید.
        </p>

        <div className="relative mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Link href="/#vitrine" className="btn-3d inline-flex items-center justify-center gap-2 rounded-full bg-cocoa px-7 py-3.5 font-bold text-cream hover:-translate-y-0.5">
            دیدن ویترین کیک‌ها <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <Link href="/#shop" className="btn-3d inline-flex items-center justify-center rounded-full border border-cocoa/20 bg-white px-7 py-3.5 font-bold text-cocoa hover:-translate-y-0.5">
            شیرینی‌های امروز
          </Link>
        </div>
      </div>
    </section>
  )
}

/** نشان کوچک «بزودی» برای دکمه‌ها/لینک‌هایی که قبلاً به استودیو می‌رفتند. */
export function SoonBadge({ className = '' }: { className?: string }) {
  return <span className={`inline-flex items-center rounded-full bg-cocoa/10 px-2 py-0.5 text-[11px] font-bold text-cocoa ${className}`}>بزودی</span>
}
