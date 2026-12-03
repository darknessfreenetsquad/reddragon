import { Gamepad2, Images, ShieldCheck, Wrench } from "lucide-react"

const features = [
  {
    number: "01",
    icon: Images,
    title: "Media, made simple",
    description: "Find, convert and share media with practical chat commands for audio, video, stickers and links.",
  },
  {
    number: "02",
    icon: ShieldCheck,
    title: "Better group control",
    description: "Give group admins quick tools for moderation, member management and safer community spaces.",
  },
  {
    number: "03",
    icon: Gamepad2,
    title: "A little more fun",
    description: "Bring games, image themes and playful extras into the conversations your community already loves.",
  },
  {
    number: "04",
    icon: Wrench,
    title: "Useful everyday tools",
    description: "From helpful utilities to status updates, Red Mini keeps the small tasks close at hand.",
  },
]

export function FeatureGrid() {
  return (
    <section className="section features-section" id="features" aria-labelledby="features-title">
      <div className="section-heading">
        <p className="eyebrow">More than a bot</p>
        <h2 id="features-title">Good tools belong <span>in the conversation.</span></h2>
        <p>Thoughtful shortcuts for the chats, communities and creators that keep things moving.</p>
      </div>
      <div className="feature-grid">
        {features.map(({ number, icon: Icon, title, description }) => (
          <article className="feature-card" key={number}>
            <div className="feature-topline"><span>{number}</span><Icon aria-hidden="true" /></div>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
