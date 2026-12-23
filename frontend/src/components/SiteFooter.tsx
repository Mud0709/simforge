import Link from "next/link";

import { SITE_LINKS } from "@/lib/nav/menus";

/** The pages about SimForge itself, at the foot of every page. */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="About SimForge">
        <ul>
          {SITE_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href}>{l.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
      <p>These are simulations. Each page lists what it leaves out.</p>
    </footer>
  );
}
