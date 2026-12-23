import type { NextConfig } from "next";

// The browser only ever talks to the Next.js origin; /api/* is proxied to FastAPI.
// This avoids CORS in development and keeps the backend URL out of client bundles.
// Note: rewrites are resolved at build time, so set BACKEND_URL before `next build`.
const backendUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // proxyTimeout: every run is planned to answer within 30 s, Next's own limit, on an ordinary computer. A slow
  // or busy one takes longer; the page then waits (and can be cancelled) instead of failing.
  // Next.js would otherwise add upgrade instructions for coding agents to AGENTS.md on every
  // `next dev` (agentUpgrade). Upgrades here are the author's decision; `npm audit` reports advisories.
  experimental: { agentUpgrade: false, proxyTimeout: 120_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
