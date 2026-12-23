import type { NextConfig } from "next";

// The browser only ever talks to the Next.js origin; /api/* is proxied to FastAPI.
// This avoids CORS in development and keeps the backend URL out of client bundles.
// Note: rewrites are resolved at build time, so set BACKEND_URL before `next build`.
const backendUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // On the public site the server stores no saved runs (backend/hosted.py), so each visitor's
  // browser keeps its own. VERCEL is set by that host's build.
  env: { NEXT_PUBLIC_RUN_STORAGE: process.env.VERCEL ? "browser" : "server" },
  experimental: {
    // Next.js would otherwise add upgrade instructions for coding agents to AGENTS.md on every
    // `next dev`. Upgrades here are the author's decision; `npm audit` reports advisories.
    agentUpgrade: false,
    // Milliseconds to wait for the API. Next's own 30 s is what every run is planned to fit on an
    // ordinary computer; on a slow or busy one the page waits, with Cancel beside it.
    proxyTimeout: 120_000,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
