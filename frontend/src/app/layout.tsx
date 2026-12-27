import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/BrandMark";
import { PageKeyboard } from "@/components/PageKeyboard";
import { EARLY_SCRIPT } from "@/lib/early";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteNav } from "@/components/SiteNav";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { WAKE_SCRIPT } from "@/lib/api/waking";
import { SITE_URL } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";
import { WakeServer } from "@/components/WakeServer";
import "./globals.css";
import "./motion.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "SimForge", template: "%s · SimForge" },
  description:
    "Physics, economics and data models you can change and run, with their assumptions and units shown.",
  openGraph: { siteName: "SimForge", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + EARLY_SCRIPT + WAKE_SCRIPT }} />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand">
            <BrandMark />
            SimForge
          </Link>
          <SiteNav />
          <ThemeSwitch />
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
