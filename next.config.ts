import type { NextConfig } from "next";

/**
 * Security headers per spec Section L.
 * CSP allows Razorpay Checkout (frame + script + connect) and Appwrite
 * (product image view URLs are served from *.cloud.appwrite.io).
 * Note: 'unsafe-inline' script style is required by Next.js's inline bootstrap
 * and by the Razorpay Checkout bundle; 'unsafe-eval' is NOT enabled in
 * production. It IS added in development only — React's dev runtime requires
 * eval() for debug features (component stacks); production React does not.
 */
const isDev = process.env.NODE_ENV === "development";

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://checkout.razorpay.com https://*.razorpay.com`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' blob: data: https://*.cloud.appwrite.io",
      "font-src 'self' data:",
      "connect-src 'self' https://*.cloud.appwrite.io https://*.razorpay.com https://api.resend.com",
      "frame-src https://api.razorpay.com https://*.razorpay.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.cloud.appwrite.io",
        pathname: "/storage/buckets/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
