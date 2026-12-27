"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { DiscsResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";

type Props = { result: DiscsResponse };

/** Rows of the event table drawn on the page (the CSV holds every row the response has). */
export const SHOWN_DISC_EVENT_ROWS = 50;

const STOP_TEXT: Record<DiscsResponse["stopped_reason"], string> = {
  duration: "the run reached the duration T",
  event_cap: "the event cap was reached",
  no_more_events: "every disc is at rest (beyond rounding), so no further collisions are computed",
  jam_cap: "the limit of 100 jams in one run was reached",
};

const KIND_TEXT: Record<DiscsResponse["events"][number]["kind"], string> = {
  pair: "discs",
  left: "left wall",
  right: "right wall",
  bottom: "bottom wall",
  top: "top wall",
  jam: "jam at a wall",
};

/** The discs an event moves: one at a wall, two in a pair, the whole group in a jam. */
function discsOf(r: DiscsResponse, e: DiscsResponse["events"][number], place: number): string {
  if (e.kind === "jam") {
    const jam = r.jams.find((j) => j.event === place);
    const group = new Set(jam?.contacts.flatMap((c) => (c.j == null ? [c.i] : [c.i, c.j])));
    return [...group]
      .sort((a, b) => a - b)
      .map((d) => d + 1)
      .join("-");
  }
  return e.j == null ? String(e.i + 1) : `${e.i + 1}-${e.j + 1}`;
}

const vec = (v: readonly number[], d = 6) => `(${v.map((a) => formatSig(a, d)).join(", ")})`;

/**
 * For two discs: the dot product of the final velocities and the angle between them, the
 * page's check of the 90° rule (plan R2). Null when either disc is at rest or there are not two.
 */
export function finalAngle(r: DiscsResponse): { dot: number; degrees: number } | null {
  if (r.v_end.length !== 2) return null;
  const [a, b] = r.v_end as [number[], number[]];
  const dot = (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0);
  const na = Math.hypot(a[0] ?? 0, a[1] ?? 0);
  const nb = Math.hypot(b[0] ?? 0, b[1] ?? 0);
  if (!(na > 0 && nb > 0)) return null;
  const c = Math.max(-1, Math.min(1, dot / (na * nb)));
  return { dot, degrees: (Math.acos(c) * 180) / Math.PI };
}

/** Visualisation: the paths of the centres (equal aspect), then momentum and energy. */
function DiscsChartsView({ result }: Props) {
  const { samples: s, discs, box_width: lx, box_height: ly } = result;
  const paths = useMemo<Data[]>(
    () => [
      {
        x: [0, lx, lx, 0, 0],
        y: [0, 0, ly, ly, 0],
        name: "Box",
        mode: "lines",
        line: { width: 1, color: "#6b7280" },
        showlegend: false,
      } as Data,
      ...discs.map(
        (_, j) =>
          ({
            x: s.x[j] ?? [],
            y: s.y[j] ?? [],
            name: `Disc ${j + 1} centre`,
            mode: "lines",
            line: { width: 2 },
          }) as Data,
      ),
    ],
    [s, discs, lx, ly],
  );
  const bookkeeping = useMemo<Data[]>(() => {
    const m = discs.map((d) => d.mass);
    const sum = (f: (j: number, k: number) => number) =>
      s.t.map((_, k) => m.reduce((acc, _m, j) => acc + f(j, k), 0));
    const px = sum((j, k) => (m[j] ?? 0) * (s.vx[j]?.[k] ?? 0));
    const py = sum((j, k) => (m[j] ?? 0) * (s.vy[j]?.[k] ?? 0));
    const ke = sum(
      (j, k) => 0.5 * (m[j] ?? 0) * ((s.vx[j]?.[k] ?? 0) ** 2 + (s.vy[j]?.[k] ?? 0) ** 2),
    );
    return [
      { x: s.t, y: px, name: "Momentum pₓ (kg m/s)", mode: "lines", line: { shape: "hv" } },
      { x: s.t, y: py, name: "Momentum p_y (kg m/s)", mode: "lines", line: { shape: "hv" } },
      {
        x: s.t,
        y: ke,
        name: "Kinetic energy (J)",
        mode: "lines",
        line: { shape: "hv" },
        yaxis: "y2",
      },
    ];
  }, [s, discs]);
  return (
    <GraphTabs>
      <Graph name="Momentum and energy">
        <PlotlyChart
          title="Momentum and kinetic energy (from the sampled velocities)"
          data={bookkeeping}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Momentum (kg m/s)" } },
            margin: { l: 64, r: 64, t: 28, b: 44 },
            yaxis2: { title: { text: "Kinetic energy (J)" }, overlaying: "y", side: "right" },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Paths">
        <PlotlyChart
          title="Paths of the centres (exact samples, to scale)"
          data={paths}
          layout={{
            xaxis: { title: { text: "Position x (m)" } },
            yaxis: { title: { text: "Position y (m)" }, scaleanchor: "x", scaleratio: 1 },
          }}
        />
      </Graph>
    </GraphTabs>
  );
}

/** Results: the counts, the stop reason, the bookkeeping and the first rows of the events. */
export function DiscsSummary({ result: r }: Props) {
  const angle = finalAngle(r);
  const rows: [string, string][] = [
    ["Collisions (all kinds)", String(r.events_total)],
    ["At the walls", String(r.wall_events)],
    ["Jams settled by the resting rule", r.jam_rule === "none" ? "rule off" : String(r.jam_events)],
    ["At the same instant as another", String(r.simultaneous_events)],
    ["Stopped because", STOP_TEXT[r.stopped_reason]],
    ["End time", `${formatSig(r.t_end, 8)} s`],
    ["Momentum P₀ → P_end", `${vec(r.p0, 8)} → ${vec(r.p_end, 8)} kg m/s`],
    ["Σ wall impulses", `${vec(r.wall_impulse_total, 8)} N s`],
    ["Kinetic energy KE₀ → KE_end", `${formatSig(r.ke0, 8)} → ${formatSig(r.ke_end, 8)} J`],
    ["Σ ΔKE of the collisions", `${formatSig(r.dke_total, 8)} J`],
    ["Final velocities", r.v_end.map((v) => vec(v)).join(", ") + " m/s"],
  ];
  if (angle) {
    rows.push(
      ["Final v₁ · v₂", `${formatSig(angle.dot, 6)} m²/s²`],
      ["Angle between the final velocities", `${formatSig(angle.degrees, 8)}°`],
    );
  }
  const shown = r.events.slice(0, SHOWN_DISC_EVENT_ROWS);
  return (
    <>
      {r.collapse_flag && (
        <p className="api-error" data-testid="collapse-label">
          Looks like inelastic collapse: the collisions crowd together faster and faster. This is a
          heuristic label, not a proof; a float run can only suggest it.
        </p>
      )}
      <dl className="stats">
        {rows.map(([label, v]) => (
          <div key={label}>
            <dt>
              <Maths text={label} />
            </dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="note">
        Every value is computed from the exact straight-line motion between collisions, in floating
        point; the momentum and energy lines balance up to rounding (see Validation). Collisions in
        2-D are chaotic: a change in the last digit of an input can change a long run completely.
      </p>
      {angle && (
        <p className="note">
          The 90° rule applies to one elastic hit between equal masses with the target at rest;
          after walls, unequal masses or e &lt; 1 the angle can be anything.
        </p>
      )}
      {/* The collapse label above already says what the backend's collapse note says. */}
      {r.notes
        .filter((n) => !(r.collapse_flag && n.startsWith("Looks like inelastic collapse")))
        .map((n) => (
          <p key={n} className="note" data-testid="run-note">
            <Maths text={n} />
          </p>
        ))}
      <h3>Collisions</h3>
      <p className="note">
        The first {shown.length} of {r.events_total} (the CSV holds the first {r.events.length}).
        Impulse is the vector on the first disc named; in a jam it is the walls&apos; whole push.
      </p>
      <div className="table-scroll">
        <table aria-label="Collisions">
          <thead>
            <tr>
              <th>#</th>
              <th>t (s)</th>
              <th>Kind</th>
              <th>Disc</th>
              <th>Impulse (N s)</th>
              <th>ΔKE (J)</th>
              <th>Velocities after (m/s)</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e, n) => (
              <tr key={n}>
                <td>{n + 1}</td>
                <td>{formatSig(e.t, 8)}</td>
                <td>
                  {KIND_TEXT[e.kind]}
                  {e.simultaneous ? " (same instant)" : ""}
                </td>
                <td>{discsOf(r, e, n)}</td>
                <td>{vec(e.impulse)}</td>
                <td>{formatSig(e.dke, 6)}</td>
                <td>{e.v_after.map((v) => vec(v)).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CsvDownloads response={r} />
    </>
  );
}

/** Validation: the per-run bookkeeping checks and the record. */
export function DiscsValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function DiscsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const DiscsCharts = memo(DiscsChartsView);
