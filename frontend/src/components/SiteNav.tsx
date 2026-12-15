"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useEffect, useRef } from "react";

import { EXPERIMENTS, MENUS, currentMenu } from "@/lib/nav/menus";

/**
 * The main navigation: four menus (native <details>, so they open with Enter or Space and work
 * without JavaScript) and one link. A menu closes when a page is chosen, when another menu
 * opens, on Escape (focus returns to its button), on a click outside and when focus leaves it.
 */
export function SiteNav() {
  const pathname = usePathname() ?? "/";
  const navRef = useRef<HTMLElement>(null);
  const active = currentMenu(pathname);

  const closeAll = (except?: Element) =>
    navRef.current?.querySelectorAll("details[open]").forEach((d) => {
      if (d !== except) d.removeAttribute("open");
    });

  // A new page closes any open menu.
  useEffect(() => closeAll(), [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) closeAll();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDetailsElement>) => {
    if (e.key !== "Escape" || !e.currentTarget.open) return;
    e.currentTarget.removeAttribute("open");
    e.currentTarget.querySelector("summary")?.focus();
  };

  return (
    <nav aria-label="Main" ref={navRef} className="site-nav">
      {MENUS.map((m) => (
        <details
          key={m.label}
          className="nav-menu"
          onToggle={(e) => e.currentTarget.open && closeAll(e.currentTarget)}
          onKeyDown={onKeyDown}
          onBlur={(e) => {
            const next = e.relatedTarget as Node | null;
            if (next && !e.currentTarget.contains(next)) e.currentTarget.removeAttribute("open");
          }}
        >
          <summary aria-current={active === m.label ? "true" : undefined}>{m.label}</summary>
          <div className="nav-panel">
            {m.groups.map((g) => (
              <div key={g.heading} className="nav-group">
                <p className="nav-heading" id={`nav-${m.label}-${g.heading}`.replaceAll(" ", "-")}>
                  {g.heading}
                </p>
                <ul aria-labelledby={`nav-${m.label}-${g.heading}`.replaceAll(" ", "-")}>
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        aria-current={pathname === l.href ? "page" : undefined}
                        onClick={() => closeAll()}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ))}
      <Link
        href={EXPERIMENTS.href}
        className="nav-link"
        aria-current={pathname === EXPERIMENTS.href ? "page" : undefined}
      >
        {EXPERIMENTS.label}
      </Link>
    </nav>
  );
}
