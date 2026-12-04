'use client'

import { useState } from 'react'
import Image, { type ImageProps } from 'next/image'
import { normalizeImageSrc } from '@/lib/img-src'

type Props = Omit<ImageProps, 'src'> & { src: string }

/**
 * پوشش next/image:
 *  - مسیرهای قدیمی .png/.jpg را به .webp نگاشت می‌کند؛
 *  - لینک‌های بیرونی (http/https) و data: که مدیر در پنل وارد کرده را بدون بهینه‌ساز سرو می‌کند
 *    (وگرنه next/image برای دامنهٔ ثبت‌نشده خطا می‌دهد)؛
 *  - تصاویر داخلی (/images و /api/img) از بهینه‌ساز Next عبور می‌کنند؛
 *  - اگر بهینه‌ساز خطا بدهد (مثلاً 400 برای عرض/کیفیتی که در تنظیمات سرور مجاز نیست)، همان عکس اصلی بدون بهینه‌ساز
 *    بارگذاری می‌شود تا هرگز عکس شکسته نمایش داده نشود.
 */
export function SmartImage({ src, alt, onError, ...rest }: Props) {
  const resolved = normalizeImageSrc(src)
  const external = /^(https?:)?\/\//i.test(resolved) || resolved.startsWith('data:')
  const [fallback, setFallback] = useState(false)
  // eslint-disable-next-line jsx-a11y/alt-text
  return (
    <Image
      src={resolved}
      alt={alt}
      unoptimized={external || fallback ? true : undefined}
      onError={(e) => {
        if (!external && !fallback) setFallback(true)
        onError?.(e)
      }}
      {...rest}
    />
  )
}
