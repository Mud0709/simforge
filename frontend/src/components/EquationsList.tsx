import type { Equation } from "@/lib/api/client";
import { Maths } from "./Maths";

/** The equations a model states, in proper notation (never as markup), shared by the Economy Lab pages. */
export function EquationsList({ equations }: { equations: Equation[] }) {
  return (
    <ul className="assumptions" aria-label="Equations">
      {equations.map((e) => (
        <li key={e.id} data-testid={`equation-${e.id}`}>
          <strong>{e.id.replaceAll("_", " ")}</strong>{" "}
          <span className="formula">
            <Maths text={e.text} whole />
          </span>
          : <Maths text={e.meaning} />
        </li>
      ))}
    </ul>
  );
}
