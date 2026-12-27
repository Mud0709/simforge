import Link from "next/link";

import { modulesOf, type Theme, themeId, themeLabel } from "@/lib/nav/foundations";
import { Maths } from "./Maths";
import { ModuleFigure } from "./ModuleFigure";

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
export function ModuleCards({
  modules,
  under = false,
}: {
  modules: readonly ModuleCard[];
  /** The list has a heading of its own. */
  under?: boolean;
}) {
  const Name = under ? "h3" : "h2";
  return (
    <ul className="modules">
      {modules.map((m) => (
        <li key={m.name} className="card module">
          <ModuleFigure of={m.href} />
          <Name>
            <Link href={m.href}>{m.name}</Link>
          </Name>
          <p className="module-question">{m.question}</p>
          <p>{m.description}</p>
          <span className="badge">
            IB <Maths text={m.syllabus} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The same cards under the parts of the guide, with a line of links to each part. */
export function ModuleThemes({
  modules,
  themes,
}: {
  modules: readonly ModuleCard[];
  themes: readonly Theme[];
}) {
  return (
    <>
      <nav className="themes" aria-label="Parts of the syllabus">
        {themes.map((t) => (
          <a key={t.part} href={`#${themeId(t)}`}>
            {themeLabel(t)}
          </a>
        ))}
      </nav>
      {themes.map((t) => (
        <section key={t.part} className="theme" aria-labelledby={themeId(t)}>
          <h2 id={themeId(t)}>{themeLabel(t)}</h2>
          <ModuleCards modules={modulesOf(t, modules)} under />
        </section>
      ))}
    </>
  );
}
