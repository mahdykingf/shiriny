import Link from 'next/link'
import { ArrowUpLeft, Plus, ShieldCheck, Sparkle } from 'lucide-react'
import { HeroStage } from './hero-stage'
import { CloudWave } from './cloud-wave'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

function Badge({ children, className, rotate }: { children: React.ReactNode; className: string; rotate: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-20 animate-float select-none rounded-full px-3 py-1 font-display text-base text-cocoa shadow-lg md:px-4 md:py-1.5 md:text-2xl ${className}`}
      style={{ '--r': rotate } as React.CSSProperties}
    >
      {children}
    </span>
  )
}

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#d9ae82] via-[#ecd0ae] to-[#fbf4e8] pt-28 md:pt-32">
      <Plus className="absolute top-32 end-[12%] size-8 animate-wiggle text-white/80" aria-hidden />
      <Sparkle className="absolute top-52 start-[8%] size-7 animate-spin-slow fill-white text-white" aria-hidden />
      <Plus className="absolute bottom-40 start-[18%] size-6 text-white/70" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-4">
        <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-white/60 bg-white/70 px-4 py-2 text-center text-xs font-bold md:text-sm">
          <ShieldCheck className="size-5 shrink-0 text-cocoa" aria-hidden />
          <span>ضمانت ۱۰۰ درصدی کیفیت، تازگی مواد اولیه و اصالت طعم در اراک</span>
        </div>

        <HeroStage
          overlay={
            <>
              <Badge className="top-[6%] start-[3%] bg-candy md:top-[8%] md:start-[10%]" rotate="-10deg">
                خوشمزه
              </Badge>
              <Badge className="hidden top-[44%] start-[2%] bg-mint md:block md:top-[46%] md:start-[16%]" rotate="8deg">
                تازه
              </Badge>
              <Badge className="hidden top-[56%] end-[3%] bg-butter md:block md:top-[58%] md:end-[12%]" rotate="-8deg">
                یامی!
              </Badge>
              <Badge className="top-[20%] end-[2%] bg-white md:top-[22%] md:end-[6%]" rotate="6deg">
                خانگی
              </Badge>

              {CUSTOM_CAKE_ENABLED && <Link
                href="/studio"
                className="group absolute end-[3%] top-[78%] z-30 hidden size-32 items-center justify-center md:flex"
                aria-label="ورود به استودیوی ساخت کیک"
              >
                <svg viewBox="0 0 100 100" className="absolute inset-0 animate-spin-slow" aria-hidden="true" focusable="false">
                  <path
                    d="M50 2 C56 2 58 8 63 9 C68 10 72 5 77 8 C82 11 80 17 84 21 C88 25 94 24 96 30 C98 36 93 39 94 45 C95 50 100 52 99 58 C98 64 92 64 90 69 C88 74 92 79 88 84 C84 88 79 85 74 88 C69 91 68 97 62 98 C56 99 54 94 50 94 C46 94 44 99 38 98 C32 97 31 91 26 88 C21 85 16 88 12 84 C8 79 12 74 10 69 C8 64 2 64 1 58 C0 52 5 50 6 45 C7 39 2 36 4 30 C6 24 12 25 16 21 C20 17 18 11 23 8 C28 5 32 10 37 9 C42 8 44 2 50 2Z"
                    fill="var(--butter)"
                  />
                  <defs>
                    <path id="ring" d="M50,50 m-34,0 a34,34 0 1,1 68,0 a34,34 0 1,1 -68,0" />
                  </defs>
                  <text fontSize="10" fontWeight="700" fill="var(--cocoa)">
                    <textPath href="#ring">سفارش کیک سفارشی • طراحی با استودیو •</textPath>
                  </text>
                </svg>
                <span className="relative flex size-11 items-center justify-center rounded-full bg-cocoa text-cream transition-transform group-hover:scale-110">
                  <ArrowUpLeft className="size-5" aria-hidden />
                </span>
              </Link>}
            </>
          }
        >
          <h1 className="text-extrude relative text-center font-display leading-[0.95]">
            <span className="block text-[21vw] md:text-[10.5rem]">یک گاز</span>
            <span className="-mt-2 block text-[16vw] md:-mt-5 md:text-[9rem]">یک دنیا شادی</span>
            <span className="sr-only"> — شیرینی‌پزی شایسته اراک</span>
          </h1>
        </HeroStage>

        <div className="relative z-30 -mt-2 flex flex-col items-center gap-3 pb-14 md:pb-16">
          <p className="rounded-full bg-white/75 px-3 py-1 text-center text-xs font-medium text-cocoa">
            کیک را بکشید تا بچرخد؛ رویش بزنید تا شمع فوت شود
          </p>
          <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link
              href="/#shop"
              className="btn-3d rounded-full bg-cocoa px-7 py-3.5 text-center font-bold text-cream focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              شیرینی‌های امروز
            </Link>
            {CUSTOM_CAKE_ENABLED ? (
              <Link
                href="/studio"
                className="btn-3d rounded-full border border-cocoa/20 bg-white px-7 py-3.5 text-center font-bold text-cocoa focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                کیک خودت را بساز
              </Link>
            ) : (
              <Link
                href="/#vitrine"
                className="btn-3d rounded-full border border-cocoa/20 bg-white px-7 py-3.5 text-center font-bold text-cocoa focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                ویترین کیک‌ها <span className="ms-1 rounded-full bg-cocoa/10 px-2 py-0.5 text-[11px]">ساخت کیک سفارشی: بزودی</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      <CloudWave className="relative z-20 -mt-10" />
    </section>
  )
}
