import { readBotApi } from "@/lib/bot-api"

export const dynamic = "force-dynamic"

export async function GET() {
  const result = await readBotApi("status")
  if (!result.ok) {
    return Response.json({ error: result.message }, { status: result.status, headers: { "Cache-Control": "no-store" } })
  }

  const upstream = result.data as Record<string, unknown>
  const uptime = typeof upstream.uptime === "number" && Number.isFinite(upstream.uptime) ? Math.max(0, Math.floor(upstream.uptime)) : null
  const activeSessions = typeof upstream.activeSessions === "number" && Number.isFinite(upstream.activeSessions) ? Math.max(0, Math.floor(upstream.activeSessions)) : null

  return Response.json({
    status: upstream.status === "online" ? "online" : "offline",
    botName: typeof upstream.botName === "string" ? upstream.botName.slice(0, 60) : "Red Mini",
    uptime,
    activeSessions,
  }, { headers: { "Cache-Control": "no-store" } })
}
