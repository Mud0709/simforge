import Link from "next/link";

import { ModuleFigure } from "./ModuleFigure";
import { CarriedQuestion, OPEN_QUESTION } from "./PageTransition";

export interface ModuleCard {
  name: string;
  /** The part of the IB guide it follows. */
  syllabus: string;
  href: string;
  /** The question the page asks under its title. */
  question: string;
  description: string;
}

/** The IB Foundations modules of one subject, one card each. */
export function ModuleCards({ modules }: { modules: readonly ModuleCard[] }) {
  return (
    <ul className="modules">
      {modules.map((m) => (
        <li key={m.name} className="card module">
          <ModuleFigure of={m.href} />
          <h2>
            <Link href={m.href} transitionTypes={[OPEN_QUESTION]}>
              {m.name}
            </Link>
          </h2>
          <CarriedQuestion href={m.href}>
            <p className="module-question">{m.question}</p>
          </CarriedQuestion>
          <p>{m.description}</p>
          <span className="badge">IB {m.syllabus}</span>
        </li>
      ))}
    </ul>
  );
}
