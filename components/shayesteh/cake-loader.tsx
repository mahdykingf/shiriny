import { cn } from '@/lib/utils'

type Props = {
  /** متن زیر کیک؛ برای حذف، رشتهٔ خالی بدهید */
  label?: string
  /** sm: کنار دکمه/کارت، md: داخل بخش، lg: تمام‌صفحه */
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const DIMS = { sm: 'w-14', md: 'w-24', lg: 'w-36' } as const

/**
 * انیمیشن لودینگ کیک‌مانند: سه طبقه یکی‌یکی روی بشقاب فرود می‌آیند، خامه می‌چکد، شمع روشن می‌شود و می‌لرزد.
 * فقط SVG + CSS (بدون جاوااسکریپت و بدون وابستگی)؛ با prefers-reduced-motion ثابت و کامل نمایش داده می‌شود.
 */
export function CakeLoader({ label = 'در حال آماده‌سازی…', size = 'md', className }: Props) {
  return (
    <div role="status" aria-live="polite" className={cn('flex flex-col items-center justify-center gap-2 text-cocoa', className)}>
      <svg viewBox="0 0 120 120" className={cn('cake-loader h-auto overflow-visible', DIMS[size])} aria-hidden>
        {/* بشقاب */}
        <ellipse cx="60" cy="104" rx="50" ry="7" fill="#2c1810" opacity="0.14" />
        <rect x="12" y="96" width="96" height="9" rx="4.5" fill="#fff7ea" stroke="#e5cfa8" />
        {/* طبقهٔ پایین */}
        <g className="cl-tier cl-t1">
          <rect x="22" y="70" width="76" height="26" rx="6" fill="#d99a5b" />
          <rect x="22" y="70" width="76" height="9" rx="4.5" fill="#fff4ec" />
        </g>
        {/* طبقهٔ میانی */}
        <g className="cl-tier cl-t2">
          <rect x="32" y="48" width="56" height="22" rx="6" fill="#f2b8cc" />
          <rect x="32" y="48" width="56" height="8" rx="4" fill="#fff4ec" />
          <circle cx="42" cy="63" r="2" fill="#fff" opacity="0.8" />
          <circle cx="60" cy="61" r="2" fill="#fff" opacity="0.8" />
          <circle cx="78" cy="63" r="2" fill="#fff" opacity="0.8" />
        </g>
        {/* طبقهٔ بالا */}
        <g className="cl-tier cl-t3">
          <rect x="42" y="30" width="36" height="18" rx="5" fill="#8a4b2a" />
          <rect x="42" y="30" width="36" height="7" rx="3.5" fill="#4a2516" />
          <path d="M48 37v6M58 37v9M68 37v5" stroke="#4a2516" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        {/* گیلاس */}
        <g className="cl-cherry">
          <circle cx="60" cy="24" r="5" fill="#e23b4e" />
          <circle cx="58.3" cy="22.3" r="1.4" fill="#fff" opacity="0.7" />
        </g>
        {/* شمع و شعله */}
        <g className="cl-candle">
          <rect x="58.5" y="6" width="3" height="11" rx="1.5" fill="#7ac7e8" />
          <path className="cl-flame" d="M60 -1c3 3 3.6 6 0 8.2-3.6-2.2-3-5.2 0-8.2z" fill="#ffb02e" />
          <path className="cl-flame" d="M60 2c1.4 1.6 1.6 3 0 4-1.6-1-1.4-2.4 0-4z" fill="#fff3b0" />
        </g>
        {/* شکرپاش‌های در حال افتادن */}
        <g className="cl-sprinkles">
          <rect className="cl-s cl-s1" x="26" y="14" width="6" height="2.4" rx="1.2" fill="#e6b422" />
          <rect className="cl-s cl-s2" x="92" y="20" width="6" height="2.4" rx="1.2" fill="#7ac7e8" />
          <rect className="cl-s cl-s3" x="84" y="8" width="6" height="2.4" rx="1.2" fill="#e23b4e" />
          <rect className="cl-s cl-s4" x="32" y="26" width="6" height="2.4" rx="1.2" fill="#9bc46a" />
        </g>
      </svg>
      {label && <p className="text-xs font-bold text-cocoa/80 sm:text-sm">{label}</p>}
      {!label && <span className="sr-only">در حال بارگذاری</span>}
    </div>
  )
}

/** پوشش تمام‌ناحیه با کیک لودینگ؛ برای جایگزین بخش‌هایی که دیر بارگذاری می‌شوند (کارت سبد، پنل، صحنهٔ سه‌بعدی) */
export function CakeLoaderOverlay({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={cn('absolute inset-0 z-[3] flex items-center justify-center bg-cream/70 backdrop-blur-[2px]', className)}>
      <CakeLoader label={label} size="md" />
    </div>
  )
}
