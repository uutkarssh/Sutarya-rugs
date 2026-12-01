import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/providers";
import { ZoomGuard } from "@/components/providers/zoom-guard";
import { SITE_NAME } from "@/lib/constants";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// Body font — Inter (spec Section E).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

// Heading font — Plus Jakarta Sans, weights 500 & 600 (spec Section E).
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Sutarya Rugs | Handwoven Rugs & Handicrafts from Bhadohi",
    template: "%s | Sutarya Rugs",
  },
  description:
    "Sutarya Rugs is a handwoven rug and handicraft brand based in Bhadohi, Uttar Pradesh, India. Hand-knotted rugs, kilims, jute weaves and crafts from weaver families — free shipping across India.",
  keywords: ["Sutarya Rugs", "Sutarya Rugs Bhadohi", "handwoven rugs", "Bhadohi rugs", "hand-knotted carpets", "kilim", "jute rugs", "Indian handicrafts"],
  applicationName: SITE_NAME,
  alternates: {
    canonical: "/",
    languages: {
      "en-IN": siteUrl,
      "x-default": siteUrl,
    },
  },
  openGraph: {
    type: "website",
    siteName: "Sutarya Rugs",
    title: "Sutarya Rugs | Handwoven Rugs & Handicrafts from Bhadohi",
    description: "Handwoven rugs, kilims, jute rugs and handicrafts from weaver families in Bhadohi, Uttar Pradesh.",
    url: siteUrl,
    locale: "en_IN",
    images: [{ url: "/brand/og-default.png", width: 1200, height: 630, alt: "Sutarya Rugs — handwoven in Bhadohi" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sutarya Rugs | Handwoven Rugs & Handicrafts from Bhadohi",
    description: "Handwoven rugs and handicrafts from weaver families in Bhadohi, Uttar Pradesh.",
    images: ["/brand/og-default.png"],
  },
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/brand/site.webmanifest",
};

// Zoom disabled across the entire app (public site AND admin) — an explicit
// owner decision. maximumScale/userScalable use the Next.js Viewport export
// (never a hand-written <meta> tag). iOS Safari ignores these flags; the
// ZoomGuard client component blocks its gesture events, plus desktop
// Ctrl/Cmd+wheel and Ctrl/Cmd+/-/0. Browser-menu zoom cannot be blocked.
export const viewport: Viewport = {
  themeColor: "#EFEDE8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className={`${inter.variable} ${jakarta.variable} antialiased`}>
        <ZoomGuard />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
