import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/BrandMark";
import { PageKeyboard } from "@/components/PageKeyboard";
import { EARLY_SCRIPT } from "@/lib/early";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNav } from "@/components/SiteNav";
import { WakeServer } from "@/components/WakeServer";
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
        <script dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand">
            <BrandMark />
            SimForge
          </Link>
          <SiteNav />
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
        <PageKeyboard />
        <WakeServer />
      </body>
    </html>
  );
}
