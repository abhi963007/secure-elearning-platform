import type { NextConfig } from "next";

/**
 * Security headers that don't depend on the request. The per-request nonce-based
 * Content-Security-Policy is set in src/proxy.ts.
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(), encrypted-media=(self \"https://player.vdocipher.com\" \"https://iframe.mediadelivery.net\")",
  },
];

const nextConfig: NextConfig = {
  // Auth decisions (kill switch, expiry, device lock) must be evaluated on every request,
  // so this app renders dynamically and does not use Cache Components.
  cacheComponents: false,
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "lh3.googleusercontent.com" }],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "3mb", // CSV imports
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
