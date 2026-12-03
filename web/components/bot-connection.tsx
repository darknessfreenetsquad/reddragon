"use client"

import useSWR from "swr"
import { Activity, RefreshCw, Radio, TerminalSquare } from "lucide-react"

type BotStatus = {
  status: "online" | "offline"
  botName: string
  uptime: number | null
  activeSessions: number | null
}

type BotCatalog = {
  commandCount: number
  groups: Array<{ name: string; commands: string[] }>
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Bot service unavailable")
  return data as T
}

function formatUptime(seconds: number | null) {
  if (seconds === null) return "—"
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

export function BotConnection() {
  const { data: status, error: statusError, isLoading: statusLoading, mutate: refreshStatus } = useSWR<BotStatus>("/api/bot/status", fetchJson, { refreshInterval: 30_000, revalidateOnFocus: true, dedupingInterval: 15_000 })
  const { data: catalog, error: catalogError } = useSWR<BotCatalog>("/api/bot/catalog", fetchJson, { refreshInterval: 60_000, revalidateOnFocus: true, dedupingInterval: 30_000 })

  const configMissing = statusError?.message.includes("not configured") || catalogError?.message.includes("not configured")
  const isOnline = status?.status === "online"
  const stateLabel = statusLoading && !statusError ? "Checking" : isOnline ? "Online" : configMissing ? "Setup needed" : "Offline"
  const statusMessage = configMissing
    ? "Add the separately hosted bot’s base URL as BOT_API_URL in Vercel to enable live status and commands."
    : statusError
      ? "The website proxy could not reach the bot API. Check the bot host and its /api/status route."
      : "Live status is read from the bot API. Session identifiers and database credentials stay server-side."

  return (
    <div className="bot-connection" aria-labelledby="bot-connection-title">
      <div className="bot-connection-head">
        <div className="bot-connection-mark"><Radio aria-hidden="true" /></div>
        <div className="bot-connection-title-wrap">
          <p className="bot-connection-kicker">RED MINI / SERVICE LINK</p>
          <h3 id="bot-connection-title">{status?.botName || "Red Mini"}</h3>
        </div>
        <span className={`bot-state ${isOnline ? "online" : statusLoading && !statusError ? "checking" : "offline"}`} aria-live="polite">
          <span className="bot-state-dot" />{stateLabel}
        </span>
      </div>
      <p className="bot-connection-message" role="status" aria-live="polite">{statusMessage}</p>
      <div className="bot-metrics">
        <div className="bot-metric"><Activity aria-hidden="true" /><span>Service</span><strong>{isOnline ? "Responding" : statusLoading && !statusError ? "Checking" : "Unavailable"}</strong></div>
        <div className="bot-metric"><TerminalSquare aria-hidden="true" /><span>Live commands</span><strong>{catalog ? catalog.commandCount : "—"}</strong></div>
        <div className="bot-metric"><Radio aria-hidden="true" /><span>Uptime</span><strong>{formatUptime(status?.uptime ?? null)}</strong></div>
      </div>
      {catalog && catalog.groups.length > 0 ? (
        <div className="live-command-list">
          {catalog.groups.slice(0, 3).map((group) => (
            <div className="live-command-group" key={group.name}>
              <span>{group.name}</span>
              <div>{group.commands.slice(0, 8).map((command) => <code key={`${group.name}-${command}`}>{command}</code>)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="catalog-empty"><span>LIVE COMMAND CATALOG</span><p>{configMissing ? "Connect BOT_API_URL to show commands served by the bot." : catalogError ? "The catalog will appear when the bot API is reachable." : "Loading the command catalog…"}</p></div>
      )}
      <button className="refresh-status" type="button" onClick={() => { void refreshStatus() }}>
        <RefreshCw aria-hidden="true" /> Refresh service status
      </button>
    </div>
  )
}
