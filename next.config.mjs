/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // جداسازی پنجره‌ها (جلوگیری از window.opener از سایت‌های دیگر) و بستن سیاست‌های قدیمی Flash/PDF
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
]

// Content-Security-Policy. Next.js اسکریپت‌های inline تولید می‌کند و بدون nonce فقط با 'unsafe-inline' کار می‌کنند؛
// پس محافظت اصلی اینجا: بستن منبع اسکریپت به همین دامنه، جلوگیری از iframe/فرم/base خارجی و ممنوعیت object.
// تصاویر https مجازند چون مدیر می‌تواند عکس محصول را با لینک بگذارد (نماد اعتماد هم از trustseal.enamad.ir می‌آید).
const isDev = process.env.NODE_ENV !== 'production'
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ')
securityHeaders.push({ key: 'Content-Security-Policy', value: csp })

const nextConfig = {
  typescript: {
    // خطاهای تایپ build را متوقف می‌کنند. فقط در اضطرار: ALLOW_TS_ERRORS=1 در متغیرهای محیطی
    ignoreBuildErrors: process.env.ALLOW_TS_ERRORS === '1',
  },

  images: {
    // ⚠️ قبلاً `unoptimized: true` بود؛ یعنی PNG های ۱٫۴ مگابایتی عیناً به مرورگر می‌رسید.
    // حالا next/image هر تصویر را به اندازهٔ واقعی نمایش، با فرمت WebP و کش یک‌ماهه تحویل می‌دهد.
    formats: ['image/webp'], // اگر خواستید کوچک‌تر هم شود: ['image/avif', 'image/webp']
    deviceSizes: [480, 640, 768, 1024, 1280, 1536],
    imageSizes: [32, 48, 64, 96, 128, 256, 384],
    // فقط همین کیفیت‌ها مجازند (در کامپوننت‌ها از همین مقادیر استفاده شده)
    qualities: [60, 70, 75, 85],
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },

  // کتابخانهٔ PostgreSQL باید از باندل بیرون بماند
  serverExternalPackages: ['pg'],

  poweredByHeader: false,
  compress: true,

  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // تصاویر ثابت سایت (نام‌ها هش ندارند؛ پس یک هفته کش + بازبینی در پس‌زمینه)
      {
        source: '/images/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      // پنل مدیریت و ورود هرگز کش نشوند و ایندکس نشوند
      { source: '/admin/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ]
  },
}

export default nextConfig
