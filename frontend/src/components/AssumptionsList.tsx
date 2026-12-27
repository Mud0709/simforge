import type { Assumption } from "@/lib/api/client";
import { Maths } from "./Maths";

/** A model's stated assumptions, as returned with every run (shared by all three labs). */
export function AssumptionsList({ assumptions }: { assumptions: Assumption[] }) {
  return (
    <ul className="assumptions">
      {assumptions.map((a) => (
        <li key={a.id}>
          <Maths text={a.statement} />
        </li>
      ))}
    </ul>
  );
}
