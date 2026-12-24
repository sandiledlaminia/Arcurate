import type { NextConfig } from "next";

// Sent with every page and API answer. They tell the browser to be strict.
const securityHeaders = [
  // Always use the encrypted address for the next year.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  // Other websites may not show Arcurate inside a frame, or redirect its forms.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Tell other websites only our address, never the page. Invitation links are private.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Keep the app out of search results. The website for that is arcurate.app.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  // Collects only the files the server needs, which keeps the container small.
  output: "standalone",
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
