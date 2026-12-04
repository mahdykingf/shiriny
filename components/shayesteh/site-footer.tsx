'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CloudWave } from './cloud-wave'
import { Logo } from './logo'
import { ENAMAD } from '@/lib/site'

export function SiteFooter() {
  const pathname = usePathname()
  if (pathname.startsWith('/admin')) return null
  return (
    <footer className="bg-cocoa text-cream">
      <CloudWave className="-mb-px rotate-180 bg-cocoa" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between">
        <Logo light />
        <nav aria-label="پیوندهای پایین صفحه" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-cream/80">
          <Link href="/privacy" className="hover:text-cream">حریم خصوصی</Link>
          <Link href="/terms" className="hover:text-cream">قوانین و مقررات</Link>
          <Link href="/returns" className="hover:text-cream">شرایط مرجوعی</Link>
        </nav>
        <div className="flex items-center gap-4">
          {/* نماد اعتماد الکترونیکی؛ فقط وقتی شناسه و کد از enamad.ir در env تنظیم شده باشد نمایش داده می‌شود */}
          {ENAMAD.id && ENAMAD.code && (
            <a
              referrerPolicy="origin"
              target="_blank"
              rel="noopener"
              href={`https://trustseal.enamad.ir/?id=${encodeURIComponent(ENAMAD.id)}&Code=${encodeURIComponent(ENAMAD.code)}`}
              className="rounded-xl bg-white p-1"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                referrerPolicy="origin"
                src={`https://trustseal.enamad.ir/logo.aspx?id=${encodeURIComponent(ENAMAD.id)}&Code=${encodeURIComponent(ENAMAD.code)}`}
                alt="نماد اعتماد الکترونیکی"
                width={64}
                height={64}
                loading="lazy"
                className="size-16 object-contain"
              />
            </a>
          )}
          <p className="text-xs text-cream/60">© شیرینی‌پزی شایسته، اراک</p>
        </div>
      </div>
    </footer>
  )
}
