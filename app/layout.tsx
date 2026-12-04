import type { Metadata, Viewport } from 'next'
import { StoreProvider } from '@/lib/store'
import { getCatalogSafe } from '@/lib/db'
import { SiteHeader } from '@/components/shayesteh/site-header'
import { CartDrawerLazy } from '@/components/shayesteh/cart-drawer-lazy'
import { SupportWidget } from '@/components/shayesteh/support-widget'
import { SiteFooter } from '@/components/shayesteh/site-footer'
import { SplashLoader } from '@/components/shayesteh/splash-loader'
import { PageViewTracker } from '@/components/shayesteh/page-view-tracker'
import { SITE, SITE_URL } from '@/lib/site'
import { LEGACY_BROWSER_SCRIPT } from '@/lib/legacy-browser'
import './globals.css'

// فونت‌ها از پوشهٔ public/fonts و با @font-face در globals.css بارگذاری می‌شوند (بدون وابستگی به Google).

// صفحات کش می‌شوند و هر ۳۰ ثانیه با کاتالوگ تازهٔ دیتابیس بازتولید می‌شوند (ISR)؛ مرورگر هم هنگام mount کاتالوگ زنده را می‌گیرد.
export const revalidate = 30

export const metadata: Metadata = {
  title: {
    default: 'شیرینی‌پزی شایسته | کیک تولد و شیرینی تازه در اراک',
    template: '%s',
  },
  description: SITE.description,
  metadataBase: new URL(SITE_URL),
  applicationName: SITE.name,
  // './' یعنی canonical هر صفحه همان آدرس خودش (نسبت به metadataBase)
  alternates: { canonical: './' },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-light-32x32.png', sizes: '32x32', type: 'image/png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', sizes: '32x32', type: 'image/png', media: '(prefers-color-scheme: dark)' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'fa_IR',
    siteName: SITE.name,
    title: 'شیرینی‌پزی شایسته | کیک تولد و شیرینی تازه در اراک',
    description: SITE.description,
    url: '/',
    images: [{ url: '/images/hero-cake.webp', alt: 'کیک تولد شیرینی‌پزی شایسته' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'شیرینی‌پزی شایسته | کیک تولد و شیرینی تازه در اراک',
    description: SITE.description,
    images: ['/images/hero-cake.webp'],
  },
}

// داده ساختاریافتهٔ کسب‌وکار محلی (schema.org Bakery)
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Bakery',
  name: SITE.name,
  url: SITE_URL,
  image: `${SITE_URL}/images/hero-cake.webp`,
  description: SITE.description,
  telephone: SITE.phoneTel,
  address: { '@type': 'PostalAddress', streetAddress: SITE.address, addressLocality: SITE.city, addressCountry: 'IR' },
  // شنبه تا پنجشنبه (جمعه تعطیل)
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
      opens: `${String(SITE.openHour).padStart(2, '0')}:00`,
      closes: `${String(SITE.closeHour).padStart(2, '0')}:00`,
    },
  ],
}

export const viewport: Viewport = {
  themeColor: '#3a2115',
  colorScheme: 'light',
  viewportFit: 'cover',
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const catalog = await getCatalogSafe()
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="antialiased">
        {/* اگر اسپلش در همین نشست دیده شده، پیش از اولین رنگ‌آمیزی پنهانش کن (بدون چشمک)؛ بدون JS هم نمایش داده نمی‌شود */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('sh-splash')==='1')document.documentElement.classList.add('no-splash')}catch(e){}" }} />
        <noscript><style>{'.splash{display:none!important}'}</style></noscript>
        <SplashLoader />
        <script dangerouslySetInnerHTML={{ __html: LEGACY_BROWSER_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
        <StoreProvider initialCatalog={catalog}>
          <PageViewTracker />
          <SiteHeader />
          {children}
          <SiteFooter />
          <CartDrawerLazy />
          <SupportWidget />
        </StoreProvider>
      </body>
    </html>
  )
}
