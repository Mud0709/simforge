import type { Equation } from "@/lib/api/client";

/** The equations a model states, as plain text (never markup), shared by the Economy Lab pages. */
export function EquationsList({ equations }: { equations: Equation[] }) {
  return (
    <ul className="assumptions" aria-label="Equations">
      {equations.map((e) => (
        <li key={e.id} data-testid={`equation-${e.id}`}>
          <strong>{e.id.replaceAll("_", " ")}</strong> <code>{e.text}</code>: {e.meaning}
        </li>
      ))}
    </ul>
  );
}
