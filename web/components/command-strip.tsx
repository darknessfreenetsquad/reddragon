import { ArrowUpRight } from "lucide-react"

const commands = [
  { group: "Media", items: [".play", ".ytvideo", ".ytaudio", ".sticker", ".to-url"] },
  { group: "Community", items: [".kick", ".mute", ".open", ".adddescription"] },
  { group: "Everyday", items: [".ping", ".alive", ".menu", ".imagetheme"] },
]

export function CommandStrip() {
  return (
    <section className="section commands-section" id="commands" aria-labelledby="commands-title">
      <div className="commands-intro">
        <p className="eyebrow">Small commands. Big convenience.</p>
        <h2 id="commands-title">Your chat, <span>with extra moves.</span></h2>
        <p>Explore a few of the things Red Mini can help your community do. Commands depend on the group and its admin settings.</p>
        <a className="text-link" href="#contact">Ask about Red Mini <ArrowUpRight aria-hidden="true" /></a>
      </div>
      <div className="command-board" aria-label="Example Red Mini commands">
        <div className="command-board-head"><span className="board-indicator" /><span>RED MINI / COMMAND DECK</span><span>RSA · 01</span></div>
        {commands.map((set) => (
          <div className="command-row" key={set.group}>
            <span className="command-group-label">{set.group}</span>
            <div className="command-tags">
              {set.items.map((item) => <code key={item}>{item}</code>)}
            </div>
          </div>
        ))}
        <p className="command-note">A quick look at the toolkit. Available commands may change as Red Mini evolves.</p>
      </div>
    </section>
  )
}
