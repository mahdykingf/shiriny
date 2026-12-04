import Link from 'next/link'

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-1.5 sm:gap-2" aria-label="شیرینی‌پزی شایسته — صفحه اصلی">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-cocoa text-cream sm:size-10" aria-hidden>
        <svg viewBox="0 0 32 32" className="size-6">
          <circle cx="16" cy="16" r="12" fill="#e7a860" />
          <circle cx="11" cy="12" r="2" fill="#3a2115" />
          <circle cx="19" cy="10" r="1.6" fill="#3a2115" />
          <circle cx="20" cy="19" r="2.2" fill="#3a2115" />
          <circle cx="12" cy="20" r="1.5" fill="#3a2115" />
          <circle cx="26" cy="9" r="3.5" fill="currentColor" className="text-cocoa" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className={`font-display text-xl sm:text-2xl ${light ? 'text-cream' : 'text-cocoa'}`}>شایسته</span>
        <span className={`hidden text-[10px] tracking-wider sm:block ${light ? 'text-cream/80' : 'text-muted-foreground'}`} dir="ltr">
          shirinyshayeste.ir
        </span>
      </span>
    </Link>
  )
}
