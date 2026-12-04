import { Hero } from '@/components/shayesteh/hero'
import { CakeVitrine } from '@/components/shayesteh/cake-vitrine'
import { ShopSection } from '@/components/shayesteh/shop-section'
import { StudioTeaser } from '@/components/shayesteh/studio-teaser'
import { ProcessSection } from '@/components/shayesteh/process-section'
import { AboutContact } from '@/components/shayesteh/about-contact'

export default function HomePage() {
  return (
    <main>
      <Hero />
      <CakeVitrine />
      <ShopSection />
      <StudioTeaser />
      <ProcessSection />
      <AboutContact />
    </main>
  )
}
