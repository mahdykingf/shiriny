'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-app flex-col items-center justify-center gap-4 bg-cream px-4 text-center">
      <h1 className="font-display text-4xl">مشکلی پیش آمد</h1>
      <p className="max-w-md leading-7 text-muted-foreground">متأسفیم، صفحه به‌درستی بارگذاری نشد. لطفاً دوباره تلاش کنید؛ اگر ادامه داشت کمی بعد سر بزنید.</p>
      <button type="button" onClick={reset} className="rounded-full bg-cocoa px-6 py-3 font-bold text-cream">
        تلاش دوباره
      </button>
    </main>
  )
}
