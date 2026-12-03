import type { Metadata, Viewport } from "next"
import "./globals.css"

const siteUrl = new URL("https://reddragonrsa.com")

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: "Red Dragon RSA — WhatsApp tools for better conversations",
  description: "Meet Red Mini, a South African WhatsApp bot with community tools, media helpers, group controls and everyday commands.",
  applicationName: "Red Dragon RSA",
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "Red Dragon RSA",
    title: "Red Dragon RSA — WhatsApp tools for better conversations",
    description: "Useful WhatsApp tools for the chats and communities that keep things moving.",
    images: [{ url: "/red-mini-banner.jpeg", width: 1600, height: 1066, alt: "RedXMD Mini Bot artwork" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Red Dragon RSA — WhatsApp tools for better conversations",
    description: "Useful WhatsApp tools for the chats and communities that keep things moving.",
    images: ["/red-mini-banner.jpeg"],
  },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#11100f",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-ZA">
      <body>{children}</body>
    </html>
  )
}
