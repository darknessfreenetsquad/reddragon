import Image from "next/image"
import { ArrowDown, ArrowUpRight } from "lucide-react"

export function Hero() {
  return (
    <section className="hero-section" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow"><span className="eyebrow-dot" /> South African roots. Worldwide reach.</p>
        <h1 id="hero-title">A little firepower for your <em>WhatsApp.</em></h1>
        <p className="hero-description">
          Meet Red Mini: a community-first WhatsApp bot packed with useful tools,
          media helpers and group controls—all ready when the conversation is.
        </p>
        <div className="hero-actions">
          <a className="button button-primary" href="#contact">Check bot status <ArrowUpRight aria-hidden="true" /></a>
          <a className="button button-quiet" href="#features">Meet Red Mini <ArrowDown aria-hidden="true" /></a>
          <a className="button button-primary" href="https://panel.reddragonrsa.com/pair" target="_blank" rel="noreferrer">Pair WhatsApp <ArrowUpRight aria-hidden="true" /></a>
        </div>
        <div className="hero-footnote"><span className="hero-footnote-line" /> Built for the group chat, not the noise.</div>
      </div>
      <div className="hero-art-wrap">
        <div className="hero-art-frame">
          <Image
            src="/red-mini-banner.jpeg"
            alt="RedXMD Mini Bot artwork with the bot name and a selection of WhatsApp commands"
            fill
            priority
            sizes="(max-width: 900px) 100vw, 52vw"
            className="hero-art"
          />
          <div className="hero-art-shade" aria-hidden="true" />
          <div className="hero-art-caption"><span>01 / RED MINI</span><span>WHATSAPP TOOLKIT</span></div>
        </div>
        <div className="hero-stamp" aria-hidden="true"><span>READY</span><strong>TO</strong><span>RESPOND</span></div>
      </div>
    </section>
  )
}
