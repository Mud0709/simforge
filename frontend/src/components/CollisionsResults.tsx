"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { LineResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";

type Props = { result: LineResponse };

/** Rows of the event table drawn on the page (the CSV holds every row the response has). */
export const SHOWN_EVENT_ROWS = 50;

const STOP_TEXT: Record<LineResponse["stopped_reason"], string> = {
  duration: "the run reached the duration T",
  event_cap: "the event cap was reached",
  no_more_events:
    "no pair is closing (beyond rounding) and no block is heading for a wall, so no further collisions are computed",
};

const KIND_TEXT: Record<LineResponse["events"][number]["kind"], string> = {
  pair: "blocks",
  left_wall: "left wall",
  right_wall: "right wall",
};

/** Visualisation: position-time lines through the exact samples, then momentum and energy. */
function CollisionsChartsView({ result }: Props) {
  const { samples: s, blocks } = result;
  const positions = useMemo<Data[]>(
    () =>
      blocks.flatMap((b, j) => [
        {
          x: s.t,
          y: s.x[j] ?? [],
          name: `Block ${j + 1} left edge`,
          mode: "lines",
          line: { width: 2 },
        } as Data,
        {
          x: s.t,
          y: (s.x[j] ?? []).map((v) => v + b.width),
          name: `Block ${j + 1} right edge`,
          mode: "lines",
          line: { width: 1, dash: "dot" },
          showlegend: false,
        } as Data,
      ]),
    [s, blocks],
  );
  // Two graphs: on one, with an axis each, two constant lines land on top of each other.
  const [momentum, kinetic] = useMemo<[Data[], Data[]]>(() => {
    const m = blocks.map((b) => b.mass);
    const p = s.t.map((_, k) => m.reduce((acc, mj, j) => acc + mj * (s.v[j]?.[k] ?? 0), 0));
    const ke = s.t.map((_, k) =>
      m.reduce((acc, mj, j) => acc + 0.5 * mj * (s.v[j]?.[k] ?? 0) ** 2, 0),
    );
    const line = { x: s.t, mode: "lines", line: { shape: "hv" } } as const;
    return [
      [{ ...line, y: p, name: "Momentum" }],
      [{ ...line, y: ke, name: "Kinetic energy", line: { shape: "hv", color: "#d97706" } }],
    ];
  }, [s, blocks]);
  return (
    <GraphTabs>
      <Graph name="Position">
        <PlotlyChart
          title="Position against time (exact samples)"
          data={positions}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Position (m)" } },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Momentum">
        <PlotlyChart
          title="Total momentum against time (from the sampled velocities)"
          data={momentum}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Momentum (kg m/s)" } },
          }}
          follow={followTime}
        />
      </Graph>
      <Graph name="Kinetic energy">
        <PlotlyChart
          title="Total kinetic energy against time (from the sampled velocities)"
          data={kinetic}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Kinetic energy (J)" }, rangemode: "tozero" },
          }}
          follow={followTime}
        />
      </Graph>
    </GraphTabs>
  );
}

/** Results: the counts, the stop reason, the bookkeeping and the first rows of the events. */
export function CollisionsSummary({ result: r }: Props) {
  const rows: [string, string][] = [
    ["Collisions (all kinds)", String(r.events_total)],
    ["At the walls", String(r.wall_events)],
    ["At the same instant as another", String(r.simultaneous_events)],
    ["Stopped because", STOP_TEXT[r.stopped_reason]],
    ["End time", `${formatSig(r.t_end, 8)} s`],
    ["Momentum P₀ → P_end", `${formatSig(r.p0, 8)} → ${formatSig(r.p_end, 8)} kg m/s`],
    ["Σ wall impulses", `${formatSig(r.wall_impulse_total, 8)} N s`],
    ["Kinetic energy KE₀ → KE_end", `${formatSig(r.ke0, 8)} → ${formatSig(r.ke_end, 8)} J`],
    ["Σ ΔKE of the collisions", `${formatSig(r.dke_total, 8)} J`],
    ["Final velocities", r.v_end.map((v) => formatSig(v, 8)).join(", ") + " m/s"],
  ];
  const shown = r.events.slice(0, SHOWN_EVENT_ROWS);
  return (
    <>
      {r.collapse_flag && (
        <p className="api-error" data-testid="collapse-label">
          Looks like inelastic collapse: the collisions crowd together faster and faster. This is a
          heuristic label, not a proof. The run stops where the closing speeds fall below the
          rounding floor, which is a limit of floating point, not a real end of the collisions.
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
        point; the momentum and energy lines balance up to rounding (see Validation).
      </p>
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <h3>Collisions</h3>
      <p className="note">
        The first {shown.length} of {r.events_total} (the CSV holds the first {r.events.length}).
        Impulse is on the block named (or the left block of a pair), + to the right.
      </p>
      <div className="table-scroll">
        <table aria-label="Collisions">
          <thead>
            <tr>
              <th>#</th>
              <th>t (s)</th>
              <th>Kind</th>
              <th>Block</th>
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
                <td>{e.kind === "pair" ? `${e.i + 1}-${e.i + 2}` : e.i + 1}</td>
                <td>{formatSig(e.impulse, 6)}</td>
                <td>{formatSig(e.dke, 6)}</td>
                <td>{e.v_after.map((v) => formatSig(v, 6)).join(", ")}</td>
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
export function CollisionsValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function CollisionsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const CollisionsCharts = memo(CollisionsChartsView);
