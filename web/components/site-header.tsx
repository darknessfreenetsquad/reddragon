import { ArrowUpRight, Smartphone } from "lucide-react"

const links = [
  { href: "#features", label: "What it does" },
  { href: "#commands", label: "Commands" },
  { href: "#contact", label: "Live bot" }
]

export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="wordmark" href="#top" aria-label="Red Dragon RSA home">
        <span className="wordmark-mark" aria-hidden="true">RD</span>
        <span className="wordmark-name">RED DRAGON<span className="wordmark-location">RSA</span></span>
      </a>
      <nav className="main-nav" aria-label="Main navigation">
        {links.map((link) => (
          <a key={link.href} href={link.href}>{link.label}</a>
        ))}
      </nav>
      <a className="header-cta" href="https://panel.reddragonrsa.com/pair" target="_blank" rel="noreferrer">
        Pair WhatsApp <Smartphone aria-hidden="true" />
      </a>
    </header>
  )
}
