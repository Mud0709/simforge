import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import type { ReactNode } from "react";

import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

// Source Serif 4 by Adobe (SIL Open Font License, ./fonts/SourceSerif4-OFL.txt), served from this
// app's own origin: neither the build nor the page contacts a font service. Variable weight and
// optical size; subset to Latin, Greek, combining marks, punctuation, arrows and maths operators.
const serif = localFont({
  src: [
    { path: "./fonts/SourceSerif4-Roman.woff2", weight: "200 900", style: "normal" },
    { path: "./fonts/SourceSerif4-Italic.woff2", weight: "200 900", style: "italic" },
  ],
  display: "swap",
  variable: "--font-serif",
});

export const metadata: Metadata = {
  title: { default: "SimForge", template: "%s · SimForge" },
  description:
    "Physics, economics and data models you can change and run, with their assumptions and units shown.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={serif.variable}>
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
