import type { Metadata } from 'next'
import { WalletView } from '@/components/shayesteh/wallet-view'

export const metadata: Metadata = {
  title: 'کیف پول و کد دعوت | شیرینی‌پزی شایسته',
  robots: { index: false, follow: false },
}

export default function WalletPage() {
  return (
    <main className="min-h-app bg-gradient-to-b from-[#ecd0ae] via-cream to-cream pt-28 pb-20 md:pt-32">
      <h1 className="mb-8 text-center font-display text-4xl md:text-6xl">کیف پول من</h1>
      <WalletView />
    </main>
  )
}
