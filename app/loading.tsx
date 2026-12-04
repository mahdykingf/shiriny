import { CakeLoader } from '@/components/shayesteh/cake-loader'

// فال‌بک Suspense هنگام جابه‌جایی بین صفحه‌ها
export default function Loading() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <CakeLoader size="lg" label="شایسته در حال آماده‌سازی است…" />
    </div>
  )
}
