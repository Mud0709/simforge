import type { ReactNode } from "react";

/**
 * The Quant pages' version of the simulator layout: settings and the run button on the left,
 * what came out on the right, graphs first. A page can hold several, each a question of its own.
 */
export function Bench({
  controls,
  empty,
  children,
}: {
  controls: ReactNode;
  /** What the right side says before there is a result. */
  empty: string;
  /** The result, or null before the first run. */
  children: ReactNode;
}) {
  return (
    <div className="bench">
      <div className="card bench-controls">{controls}</div>
      <div className="card bench-result">
        {children ? children : <p className="bench-empty">{empty}</p>}
      </div>
    </div>
  );
}

/** Assumptions and checks: always one click away, never in front of the result. */
export function BenchDetails({ children }: { children: ReactNode }) {
  return (
    <details className="bench-details">
      <summary>Assumptions and checks</summary>
      {children}
    </details>
  );
}
