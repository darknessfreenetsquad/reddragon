import { readBotApi } from "@/lib/bot-api"

export const dynamic = "force-dynamic"

export async function GET() {
  const result = await readBotApi("catalog")
  if (!result.ok) {
    return Response.json({ error: result.message }, { status: result.status, headers: { "Cache-Control": "no-store" } })
  }

  const upstream = result.data as Record<string, unknown>
  const sourceGroups = Array.isArray(upstream.groups) ? upstream.groups : []
  const groups = sourceGroups.slice(0, 20).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return []
    const group = entry as Record<string, unknown>
    const name = typeof group.name === "string" ? group.name.slice(0, 60) : "Commands"
    const commands = Array.isArray(group.commands)
      ? group.commands
          .filter((command): command is string => typeof command === "string" && /^\\.?[a-z0-9_-]{1,40}$/i.test(command))
          .slice(0, 100)
          .map((command) => command.startsWith(".") ? command : `.${command}`)
      : []
    return [{ name, commands }]
  })
  const commandCount = typeof upstream.commandCount === "number" && Number.isFinite(upstream.commandCount) ? Math.max(0, Math.floor(upstream.commandCount)) : groups.reduce((total, group) => total + group.commands.length, 0)

  return Response.json({ commandCount, groups }, { headers: { "Cache-Control": "no-store" } })
}
