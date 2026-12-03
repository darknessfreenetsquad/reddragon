type BotResource = "status" | "catalog"

type BotApiResult =
  | { ok: true; data: unknown }
  | { ok: false; status: number; message: string }

export async function readBotApi(resource: BotResource): Promise<BotApiResult> {
  const configuredUrl = process.env.BOT_API_URL?.trim()
  if (!configuredUrl) {
    return { ok: false, status: 503, message: "Bot API URL is not configured" }
  }

  let baseUrl: URL
  try {
    baseUrl = new URL(configuredUrl)
  } catch {
    return { ok: false, status: 503, message: "Bot API URL is invalid" }
  }

  const isLocalDevelopment = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(baseUrl.hostname)
  // Temporary exception for the user's known OptikLink host. Only public,
  // read-only status/catalog requests use this HTTP connection; no credentials
  // or WhatsApp session data are sent. Replace with HTTPS when TLS is available.
  const isApprovedOptikLinkHttp =
    process.env.BOT_API_ALLOW_INSECURE_HTTP === "true" &&
    baseUrl.protocol === "http:" &&
    baseUrl.hostname === "93.177.64.145" &&
    baseUrl.port === "6988"

  if (
    !(["https:", "http:"].includes(baseUrl.protocol)) ||
    (baseUrl.protocol !== "https:" && !isLocalDevelopment && !isApprovedOptikLinkHttp) ||
    baseUrl.username ||
    baseUrl.password
  ) {
    return { ok: false, status: 503, message: "Bot API URL is invalid" }
  }

  try {
    const endpoint = new URL(`/api/${resource}`, baseUrl)
    const response = await fetch(endpoint, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    })

    if (!response.ok) return { ok: false, status: 502, message: "Bot API is unavailable" }
    const data: unknown = await response.json()
    return { ok: true, data }
  } catch {
    return { ok: false, status: 502, message: "Bot API is unavailable" }
  }
}
