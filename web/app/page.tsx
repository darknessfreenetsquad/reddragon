import { CommandStrip } from "@/components/command-strip"
import { ContactSection } from "@/components/contact-section"
import { FeatureGrid } from "@/components/feature-grid"
import { Hero } from "@/components/hero"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="top">
        <Hero />
        <FeatureGrid />
        <CommandStrip />
        <ContactSection />
      </main>
      <SiteFooter />
    </>
  )
}
