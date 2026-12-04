import { existsSync } from 'node:fs'
import path from 'node:path'
import Link from 'next/link'
import { ArrowLeft, Clock, Gift, Star, Wand2 } from 'lucide-react'
import { CakePreview, type PreviewDesign } from './cake-preview'
import { DEPOSIT_PERCENT } from '@/lib/seed'
import { toFa } from '@/lib/format'
import { SmartImage } from '@/components/ui/smart-image'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'
import { SoonBadge } from './studio-coming-soon'

const S = '/images/studio/'
const demo: PreviewDesign = {
  tiers: 3,
  base: { color: '#6b3a24', image: S + 'tex-sponge-chocolate.webp' },
  filling: { color: '#d94a6a', image: S + 'tex-fill-berry.webp' },
  frosting: { color: '#f7b6cc', image: S + 'tex-pink-cream.webp' },
  drip: { color: '#3b1d10', image: S + 'tex-ganache.webp' },
  toppings: [
    { shape: 'berry', color: '#e23b4e', image: S + 'cut-strawberries.webp' },
    { shape: 'truffle', color: '#6b3a24', image: S + 'cut-truffle-dark.webp' },
  ],
  addons: [
    { shape: 'candle', color: '#ffd23f', image: S + 'cut-candle-yellow.webp' },
    { shape: 'crown', color: '#e6b422', image: S + 'cut-crown.webp' },
  ],
  message: 'تولدت مبارک',
}

/**
 * تصویر پیش‌نمایش استودیو: اگر فایل public/images/studio-preview.webp وجود داشته باشد (نسخهٔ دلخواه شما)، همان با
 * بهینه‌ساز next/image نمایش داده می‌شود (دسکتاپ و موبایل، ۱۰۰vw روی موبایل)؛ در غیر این صورت پیش‌نمایش زندهٔ سه‌بعدی.
 * برای تغییر تصویر فقط همین یک فایل را جایگزین کنید (پیشنهاد: ۱۲۰۰×۹۰۰ یا بزرگ‌تر، نسبت ۴:۳).
 */
const PREVIEW_FILE = 'studio-preview.webp'
const HAS_STATIC_PREVIEW = existsSync(path.join(process.cwd(), 'public', 'images', PREVIEW_FILE))

export function StudioTeaser() {
  return (
    <section className="bg-cream pb-16 md:pb-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
        <div className="relative order-2 rounded-[2.5rem] bg-gradient-to-br from-candy/60 via-butter/50 to-mint/60 p-6 md:order-1">
          {HAS_STATIC_PREVIEW ? (
            <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem]">
              <SmartImage src={`/images/${PREVIEW_FILE}`} alt="پیش‌نمایش استودیوی ساخت کیک شایسته" fill quality={85} sizes="(max-width: 768px) 100vw, 576px" className="object-cover" />
            </div>
          ) : (
            <CakePreview design={demo} />
          )}
          <span className="absolute top-6 end-6 rotate-6 rounded-full bg-white px-3 py-1 text-sm font-bold soft-shadow">پیش‌نمایش زنده</span>
        </div>
        <div className="order-1 md:order-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-butter px-4 py-1 text-sm font-bold">
            <Wand2 className="size-4" aria-hidden /> استودیوی ساخت کیک {!CUSTOM_CAKE_ENABLED && <SoonBadge />}
          </span>
          <h2 className="text-3d mt-4 text-balance font-display text-4xl leading-tight md:text-6xl">کیک رویایی‌ات را مثل یک بازی بساز!</h2>
          <p className="mt-4 text-pretty leading-8 text-muted-foreground">
            پایه، تعداد طبقات، فیلینگ، رویه، دریپ، تاپینگ و لوازم جشن را انتخاب کنید و همان لحظه کیک و قیمتش را ببینید. با
            پرداخت بیعانه ({toFa(DEPOSIT_PERCENT)}٪ مبلغ)، طرح شما وارد آشپزخانه می‌شود.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            <li className="flex items-center gap-3 rounded-2xl bg-white p-3 text-sm font-medium">
              <Star className="size-5 shrink-0 fill-butter text-cocoa" aria-hidden /> ۵۰ امتیاز هدیه برای هر طرح (اعضا)
            </li>
            <li className="flex items-center gap-3 rounded-2xl bg-white p-3 text-sm font-medium">
              <Gift className="size-5 shrink-0 text-cocoa" aria-hidden /> نوشته دلخواه روی کیک
            </li>
          </ul>
          {CUSTOM_CAKE_ENABLED ? (
            <Link
              href="/studio"
              className="btn-3d mt-8 inline-flex items-center gap-2 rounded-full bg-cocoa px-7 py-4 font-bold text-cream hover:-translate-y-1"
            >
              شروع طراحی کیک <ArrowLeft className="size-5" aria-hidden />
            </Link>
          ) : (
            <p
              data-testid="studio-teaser-soon"
              className="mt-8 inline-flex items-center gap-2 rounded-full border-2 border-dashed border-cocoa/30 bg-white/70 px-7 py-4 font-bold text-cocoa"
            >
              <Clock className="size-5" aria-hidden /> ساخت کیک سفارشی بزودی فعال می‌شود
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
