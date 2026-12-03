import { ArrowDownRight } from "lucide-react"
import { BotConnection } from "@/components/bot-connection"

export function ContactSection() {
  return (
    <section className="contact-section" id="contact" aria-labelledby="contact-title">
      <div className="contact-copy">
        <p className="eyebrow">A live link to Red Mini</p>
        <h2 id="contact-title">The website is separate. <span>The bot stays running.</span></h2>
        <p>Red Mini runs on its own bot host. This page reads its public health and command catalog through a server-side proxy, while session details and database credentials stay private.</p>
        <div className="contact-aside"><ArrowDownRight aria-hidden="true" /><span>Configure the bot&apos;s base URL in Vercel to turn on the live connection.</span></div>
      </div>
      <div className="bot-status-card"><BotConnection /></div>
    </section>
  )
}
