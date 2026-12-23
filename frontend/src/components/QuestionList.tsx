import Link from "next/link";

import type { NavLink } from "@/lib/nav/menus";

/** Pages listed by the question each one asks, with the page's name after it. */
export function QuestionList({ links }: { links: readonly NavLink[] }) {
  return (
    <ul className="questions">
      {links.map((l) => (
        <li key={l.href}>
          <Link href={l.href}>{l.question ?? l.label}</Link>
          {l.question && <span>{l.label}</span>}
        </li>
      ))}
    </ul>
  );
}
