"use client";

import Link from "next/link";
import { useState } from "react";

import type { ModelResponse } from "@/lib/api/client";
import {
  ENOUGH,
  MOST,
  REPEATS,
  type Row,
  graphPath,
  measurementOf,
  pointOf,
  takeReadings,
  withRow,
} from "@/lib/measure";
import { Maths } from "./Maths";

/** The table is kept while the site is open, so a look at the graph doesn't lose it. */
const tables = new Map<string, readonly Row[]>();

/** Take readings on the run on screen, change one setting, repeat, and send the table to a graph. */
export function MeasureCard({ run }: { run: ModelResponse | null }) {
  const [, redraw] = useState(0);
  const m = run && measurementOf(run);
  if (!m) return null;
  const rows = tables.get(m.key) ?? [];
  const keep = (next: readonly Row[]) => {
    tables.set(m.key, next);
    redraw((n) => n + 1);
  };
  const path = rows.length >= ENOUGH ? graphPath(m, rows) : null;
  const measured = rows.some((r) => r.setting === m.setting.value);
  const setting = m.setting.label.toLowerCase();
  return (
    <section className="card measure" aria-labelledby="measure-heading">
      <h2 id="measure-heading">Measure it, then graph it</h2>
      <p>
        Take readings here, change only the {setting}, run again and repeat. {m.how} These are
        simulated readings, not real measurements.
      </p>
      <button
        type="button"
        disabled={rows.length >= MOST && !measured}
        onClick={() => keep(withRow(rows, { setting: m.setting.value, readings: takeReadings(m) }))}
      >
        {m.button}
      </button>
      {rows.length > 0 && (
        <>
          <div className="table-scroll" tabIndex={0} role="group" aria-label="Your readings">
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    {m.setting.label} ({m.setting.unit})
                  </th>
                  {Array.from({ length: REPEATS }, (_, i) => (
                    <th key={i} scope="col">
                      {m.reading.label} {i + 1} ({m.reading.unit})
                    </th>
                  ))}
                  <th scope="col">{m.y.label}</th>
                  <th scope="col">Uncertainty ±</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const p = pointOf(m, row);
                  return (
                    <tr key={row.setting}>
                      <th scope="row">{row.setting}</th>
                      {row.readings.map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                      <td>{p.y}</td>
                      <td>{p.delta_y}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p aria-live="polite">
            {path
              ? rows.length >= MOST
                ? `${MOST} rows, the most the graph takes.`
                : `${rows.length} rows. More rows, spread out, make the gradient surer.`
              : `${rows.length} of at least ${ENOUGH} rows.${measured ? ` Now change the ${setting} and run again.` : ""}`}
          </p>
          <div className="target-actions">
            {path && (
              <Link className="button" href={path}>
                Send to the graph
              </Link>
            )}
            <button type="button" className="secondary" onClick={() => keep([])}>
              Clear the table
            </button>
          </div>
          {path && (
            <p className="note">
              On the graph, x is {m.x.label} and y is {m.y.label}. <Maths text={m.gradient} /> The
              uncertainty is half the range of the five readings.
            </p>
          )}
        </>
      )}
    </section>
  );
}
