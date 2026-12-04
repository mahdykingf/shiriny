import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const pages: Array<[string, number, MetadataRoute.Sitemap[number]['changeFrequency']]> = [
    ['/', 1, 'daily'],
    ['/lottery', 0.6, 'daily'],
    ['/terms', 0.3, 'yearly'],
    ['/privacy', 0.3, 'yearly'],
    ['/returns', 0.3, 'yearly'],
  ]
  // صفحهٔ استودیو تا وقتی «بزودی» است در نقشهٔ سایت نمی‌آید
  if (CUSTOM_CAKE_ENABLED) pages.splice(1, 0, ['/studio', 0.8, 'monthly'])
  return pages.map(([path, priority, changeFrequency]) => ({ url: `${SITE_URL}${path}`, lastModified: now, changeFrequency, priority }))
}
