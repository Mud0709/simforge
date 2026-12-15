import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SimForge", template: "%s · SimForge" },
  description:
    "Physics, economics and data models you can change and run, with their assumptions and units shown.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand">
            SimForge
          </Link>
          <nav aria-label="Main">
            <Link href="/physics/projectile">Physics Lab</Link>
            <Link href="/physics/projectile/quadratic-drag">Quadratic drag</Link>
            <Link href="/physics/projectile/integrators">Integrators</Link>
            <Link href="/physics/oscillator">Oscillators</Link>
            <Link href="/physics/collisions">Collisions</Link>
            <Link href="/physics/orbits">Orbits</Link>
            <Link href="/physics/gas">Gas</Link>
            <Link href="/economy/solow">Economy Lab</Link>
            <Link href="/economy/multiplier">Multiplier</Link>
            <Link href="/economy/ad-as">AD-AS</Link>
            <Link href="/economy/nk3">NK model</Link>
            <Link href="/quant/datasets">Quant Lab</Link>
            <Link href="/foundations">IB Foundations</Link>
            <Link href="/experiments">Experiments</Link>
          </nav>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
