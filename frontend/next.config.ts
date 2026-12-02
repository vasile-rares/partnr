import type { NextConfig } from "next";
import { BACKEND_URL } from "./src/lib/backend";

// The Content-Security-Policy is not here: its script-src needs a nonce per request, so proxy.ts sets it.
const securityHeaders = [
  // Browsers ignore it over plain http (local development); behind TLS it pins the site to https for a year.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // For browsers that do not read frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Only the Docker build asks for the self-contained server; `next start` (the e2e run) keeps the normal output.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  // Next buffers the body of a proxied request and cuts it at 10 MB, which breaks a file upload (the API allows 25 MB).
  experimental: { proxyClientMaxBodySize: "30mb" },
  // The browser only talks to this site; /api/* is forwarded to the .NET API. No CORS, and the session cookie
  // belongs to this origin. Server Components call the API directly (see src/lib/auth/session.ts).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
