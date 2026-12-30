import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The pages are static files, so there is no request to make a nonce for. Next.js starts itself with
// inline scripts, which is why those stay allowed. Everything else is closed.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "media-src 'self' https:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  images: {
    // Pictures come from public/. Addresses on other sites are shown as they are, so nobody can use
    // this site to resize pictures from anywhere on the internet.
    remotePatterns: [],
    localPatterns: [{ pathname: "/**", search: "" }],
  },
  // Year pages live at /2027. Only years match, so other addresses cannot create pages.
  rewrites: async () => [{ source: "/:year(20\\d{2})", destination: "/year/:year" }],
  redirects: async () => [
    { source: "/year/:year", destination: "/:year", permanent: true },
    // Some programs ask for this address without looking at the page first.
    { source: "/favicon.ico", destination: "/icon", permanent: false },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
    { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
  ],
};

export default nextConfig;
