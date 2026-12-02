import { ArrowUpRight } from "lucide-react"

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a className="wordmark footer-wordmark" href="#top" aria-label="Red Dragon RSA home">
        <span className="wordmark-mark" aria-hidden="true">RD</span>
        <span className="wordmark-name">RED DRAGON<span className="wordmark-location">RSA</span></span>
      </a>
      <p>Made for better conversations.</p>
      <a className="footer-top-link" href="#top">Back to top <ArrowUpRight aria-hidden="true" /></a>
      <span className="footer-copyright">© {new Date().getFullYear()} Red Dragon RSA</span>
    </footer>
  )
}
