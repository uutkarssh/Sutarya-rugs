import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/providers";
import { ZoomGuard } from "@/components/providers/zoom-guard";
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

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sutaryarugs.in";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Sutarya Rugs — Handwoven Rugs & Handicrafts from Bhadohi",
    template: "%s · Sutarya Rugs",
  },
  description:
    "Handwoven and hand-knotted rugs, kilims, jute rugs and handicrafts, woven by artisan families in Bhadohi, Uttar Pradesh. Free shipping across India.",
  keywords: ["handwoven rugs", "Bhadohi rugs", "kilim", "jute rugs", "Indian handicrafts"],
  openGraph: {
    type: "website",
    siteName: "Sutarya Rugs",
    title: "Sutarya Rugs — Handwoven in Bhadohi",
    description: "Handwoven rugs, kilims, jute rugs and handicrafts from Bhadohi, Uttar Pradesh.",
    images: [{ url: "/brand/og-default.png", width: 1200, height: 630, alt: "Sutarya Rugs" }],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/brand/favicon.svg" },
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
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${jakarta.variable} antialiased`}>
        <ZoomGuard />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
