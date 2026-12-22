import Link from "next/link";

export interface ModuleCard {
  name: string;
  /** The part of the IB guide it follows. */
  syllabus: string;
  href: string;
  description: string;
}

/** The IB Foundations modules of one subject, one card each. */
export function ModuleCards({ modules }: { modules: readonly ModuleCard[] }) {
  return (
    <ul className="modules">
      {modules.map((m) => (
        <li key={m.name} className="card module">
          <h2>{m.name}</h2>
          <span className="badge">IB {m.syllabus}</span>
          <p>{m.description}</p>
          <Link className="button" href={m.href}>
            Open {m.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
