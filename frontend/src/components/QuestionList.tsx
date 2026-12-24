import Link from "next/link";

import type { NavLink } from "@/lib/nav/menus";
import { CarriedQuestion, OPEN_QUESTION } from "./PageTransition";

/** Pages listed by the question each one asks, with the page's name after it. */
export function QuestionList({ links }: { links: readonly NavLink[] }) {
  return (
    <ul className="questions">
      {links.map((l) => (
        <li key={l.href}>
          <Link href={l.href} transitionTypes={[OPEN_QUESTION]}>
            <CarriedQuestion href={l.href}>
              <span className="question">{l.question ?? l.label}</span>
            </CarriedQuestion>
          </Link>
          {l.question && <span>{l.label}</span>}
        </li>
      ))}
    </ul>
  );
}
