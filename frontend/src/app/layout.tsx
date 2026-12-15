import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import type { ReactNode } from "react";

import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

// IBM Plex Sans (SIL Open Font License, ./fonts/IBMPlexSans-OFL.txt), served from this app's own
// origin: neither the build nor the page contacts a font service. Its digits are tabular.
const plex = localFont({
  src: "./fonts/IBMPlexSans-Variable.woff2",
  weight: "100 700",
  display: "swap",
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: { default: "SimForge", template: "%s · SimForge" },
  description: "Interactive simulations and quantitative research with explicit assumptions.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={plex.variable}>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand">
            SimForge
          </Link>
          <SiteNav />
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
