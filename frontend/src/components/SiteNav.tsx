"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";

import { EXPERIMENTS, MENUS, type NavLink, type NavMenu, currentMenu } from "@/lib/nav/menus";
import { LabFigure } from "./LabFigure";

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

  // A new page closes any open menu, in the same step, so that the menu is what the page grows out of.
  useLayoutEffect(() => closeAll(), [pathname]);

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
          <NavPanel menu={m} pathname={pathname} onChoose={() => closeAll()} />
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

/**
 * An open menu, as wide as the page: the lab's topics side by side, each under a small drawing,
 * then what the lab is about. Pointing at a page shows the question that page asks there.
 */
function NavPanel({
  menu,
  pathname,
  onChoose,
}: {
  menu: NavMenu;
  pathname: string;
  onChoose: () => void;
}) {
  const [question, setQuestion] = useState<string>();
  const page = (l: NavLink) => (
    <Link
      href={l.href}
      aria-current={pathname === l.href ? "page" : undefined}
      // Choosing another page leaves the menu open until that page is there.
      onClick={pathname === l.href ? onChoose : undefined}
      onPointerEnter={() => setQuestion(l.question)}
      onFocus={() => setQuestion(l.question)}
    >
      {l.label}
    </Link>
  );
  // A menu with one topic (IB) gives each of its links a drawing instead.
  const only = menu.groups.length === 1 ? menu.groups[0] : undefined;
  return (
    <div className="nav-panel" onPointerLeave={() => setQuestion(undefined)}>
      <div className="nav-inner">
        {only ? (
          <ul className="nav-topics nav-tiles" aria-label={only.heading}>
            {only.links.map((l) => (
              <li key={l.href}>
                <LabFigure of={l.label} />
                {page(l)}
              </li>
            ))}
          </ul>
        ) : (
          <div className="nav-topics">
            {menu.groups.map((g) => {
              const id = `nav-${menu.label}-${g.heading}`.replaceAll(" ", "-");
              return (
                <div key={g.heading} className="nav-group">
                  <LabFigure of={g.heading} />
                  <p className="nav-heading" id={id}>
                    {g.heading}
                  </p>
                  <ul aria-labelledby={id}>
                    {g.links.map((l) => (
                      <li key={l.href}>{page(l)}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        <div className="nav-about">
          <p>{question ?? menu.about}</p>
          <Link
            href={menu.index.href}
            aria-current={pathname === menu.index.href ? "page" : undefined}
            onClick={pathname === menu.index.href ? onChoose : undefined}
          >
            {menu.index.label}
          </Link>
        </div>
      </div>
    </div>
  );
}
