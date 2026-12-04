import { cn } from '@/lib/utils'

/**
 * جایگزین خنثی برای محصولی که عکس ندارد: طرح خطی ساده (قاب عکس) + متن «بدون تصویر».
 * عمداً عکس واقعی (کیک و ...) نیست تا هیچ‌وقت با تصویر یک محصول واقعی اشتباه گرفته نشود.
 * ظرف والد باید `relative` باشد؛ این کامپوننت کل فضای آن را پر می‌کند.
 * compact ⇒ فقط آیکون (برای بندانگشتی‌های کوچک).
 */
export function NoImage({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div role="img" aria-label="بدون تصویر" className={cn('absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-muted/70 text-muted-foreground', className)}>
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={compact ? 'size-5' : 'size-10 max-w-[40%]'}>
        <rect x="6" y="10" width="36" height="28" rx="5" />
        <circle cx="17" cy="20" r="3" />
        <path d="M6 33l10-9 8 7 6-5 12 10" />
      </svg>
      {!compact && <span className="text-xs font-bold">بدون تصویر</span>}
    </div>
  )
}
