"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsCollisionsResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Maths } from "./Maths";
import { CollisionPlaneScene } from "./foundations/CollisionPlaneScene";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";
import { CollisionScene } from "./animation/CollisionScene";

type Props = { result: FoundationsCollisionsResponse };

/** Plan TRACK_A_A2 D12: what the IB guide asks for, and what goes beyond it. */
export const SYLLABUS = "IB syllabus (A.2)";
export const EXTENSION = "Extension";
export const CHOICE = "Modelling choice";

const OUTCOME_TEXT: Record<FoundationsCollisionsResponse["outcome"], string> = {
  elastic: "Elastic: kinetic energy is kept",
  inelastic: "Inelastic: some kinetic energy is lost",
  perfectly_inelastic: "Perfectly inelastic: the bodies move off together",
  explosion: "Explosion: kinetic energy is released",
  energy_gained: "Kinetic energy gained: needs a stored energy source",
};

function Badge({ text }: { text: string }) {
  return (
    <span className="badge" data-testid="ib-badge">
      {text}
    </span>
  );
}

function is2d(r: FoundationsCollisionsResponse): boolean {
  return r.setup.kind === "collision_2d";
}

function bars(
  labels: string[],
  before: number[],
  after: number[],
  unit: string,
): { data: Data[]; layout: object } {
  return {
    data: [
      { type: "bar", name: "Before", x: labels, y: before } as Data,
      { type: "bar", name: "After", x: labels, y: after } as Data,
    ],
    layout: { barmode: "group", yaxis: { title: { text: unit } } },
  };
}

/** Visualisation: momentum and energy bars, the force-time graph, the animation or vectors. */
function ChartsView({ result: r }: Props) {
  const two = is2d(r);
  const [b1, b2] = r.bodies as [(typeof r.bodies)[0], (typeof r.bodies)[0]];
  const momentum = useMemo(() => {
    const comps = two ? [0, 1] : [0];
    const axis = ["x", "y"];
    const labels = comps.flatMap((k) =>
      ["p₁", "p₂", "Total"].map((n) => (two ? `${n} (${axis[k]})` : n)),
    );
    const pick = (key: "p_before" | "p_after", total: number[]) =>
      comps.flatMap((k) => [b1[key][k] ?? 0, b2[key][k] ?? 0, total[k] ?? 0]);
    return bars(
      labels,
      pick("p_before", r.p_before),
      pick("p_after", r.p_after),
      "Momentum p (kg m/s)",
    );
  }, [r, two, b1, b2]);
  const energy = useMemo(
    () =>
      bars(
        ["Ek₁", "Ek₂", "Total"],
        [b1.ke_before, b2.ke_before, r.ke_before],
        [b1.ke_after, b2.ke_after, r.ke_after],
        "Kinetic energy (J)",
      ),
    [r, b1, b2],
  );
  const pulse = useMemo<Data[]>(() => {
    const { t, force, average_force: avg } = r.pulse;
    const dt = t[t.length - 1] ?? 0;
    return [
      { x: t, y: force, name: "Force on body 2 (assumed shape)", mode: "lines" } as Data,
      {
        x: [0, 0, dt, dt],
        y: [0, avg, avg, 0],
        name: "Average force",
        mode: "lines",
        line: { dash: "dash" },
      } as Data,
    ];
  }, [r]);
  const vectors = useMemo<Data[]>(() => {
    if (!two) return [];
    const chain = (key: "p_before" | "p_after", name: string, dash: string): Data =>
      ({
        x: [0, b1[key][0], (b1[key][0] ?? 0) + (b2[key][0] ?? 0)],
        y: [0, b1[key][1], (b1[key][1] ?? 0) + (b2[key][1] ?? 0)],
        name,
        mode: "lines+markers",
        line: { dash },
      }) as Data;
    return [
      chain("p_before", "Before: p₁ then p₂", "solid"),
      chain("p_after", "After: p₁ then p₂", "dot"),
      {
        x: [0, r.p_before[0]],
        y: [0, r.p_before[1]],
        name: "Total momentum",
        mode: "lines",
        line: { width: 4 },
      } as Data,
    ];
  }, [r, two, b1, b2]);

  return (
    <GraphTabs>
      <Graph name="Momentum">
        <PlotlyChart
          title="Momentum before and after"
          data={momentum.data}
          layout={momentum.layout}
        />
      </Graph>
      <Graph name="Kinetic energy">
        <PlotlyChart
          title="Kinetic energy before and after"
          data={energy.data}
          layout={energy.layout}
        />
      </Graph>
      <Graph name="Force and time">
        <PlotlyChart
          title="Force-time graph: the area is the impulse J (pulse shape is a modelling choice)"
          data={pulse}
          layout={{
            xaxis: { title: { text: "Time (s)" } },
            yaxis: { title: { text: "Force F (N)" }, rangemode: "tozero" },
          }}
        />
      </Graph>
      {two && (
        <Graph name="Momentum vectors">
          <PlotlyChart
            title="Momentum vectors, tip to tail: p₁ + p₂ ends at the same point before and after"
            data={vectors}
            layout={{
              xaxis: { title: { text: "Momentum in x, pₓ (kg m/s)" } },
              yaxis: {
                title: { text: "Momentum in y, p_y (kg m/s)" },
                scaleanchor: "x",
                scaleratio: 1,
              },
            }}
          />
        </Graph>
      )}
    </GraphTabs>
  );
}

/** The animation: in 1-D the Phase 4 collision scene, from the response's exact frames. */
export function collisionScene(r: FoundationsCollisionsResponse) {
  const fr = r.frames;
  if (!fr) return <CollisionPlaneScene key={r.metadata.run_id} run={r} />;
  const span = Math.max(...fr.x1.map(Math.abs), ...fr.x2.map(Math.abs), 1);
  const w = 0.2 * span; // a drawing width, not a property of the bodies
  const explosion = r.setup.kind === "explosion_1d";
  return (
    <>
      <CollisionScene
        key={r.metadata.run_id}
        t={fr.t}
        x={[fr.x1.map((x) => x - w), fr.x2]}
        widths={[w, w]}
        masses={r.bodies.map((b) => b.mass)}
        leftWall={null}
        rightWall={null}
        eventTimes={explosion ? [] : [0]}
        eventsTotal={explosion ? 0 : 1}
        framesSkipCollisions={false}
      />
      <p className="note">
        {explosion
          ? "The two parts move together until t = 0, then push apart. "
          : "The bodies touch at t = 0. "}
        The cart width is for drawing only.
      </p>
    </>
  );
}

function vec(v: number[], two: boolean): string {
  return two ? `(${formatSig(v[0] ?? 0, 6)}, ${formatSig(v[1] ?? 0, 6)})` : formatSig(v[0] ?? 0, 6);
}

/** Results: velocities, momentum, energy, impulse and force, each with its syllabus badge. */
export function FoundationsCollisionsSummary({ result: r }: Props) {
  const two = is2d(r);
  const [b1, b2] = r.bodies as [(typeof r.bodies)[0], (typeof r.bodies)[0]];
  const kind = r.setup.kind;
  // e = 0 (stuck together) is momentum alone, syllabus; any other e uses the e-formula (D12).
  const eFormula = r.setup.kind === "collision_1d" && r.setup.e !== 0;
  const ruleBadge = eFormula ? EXTENSION : SYLLABUS;
  const ruleHow =
    kind === "collision_1d"
      ? "formula: momentum conservation with Newton's restitution law (e)"
      : kind === "explosion_1d"
        ? "formula: momentum conservation, (m₁ + m₂)u = m₁v₁ + m₂v₂"
        : "formula: momentum conservation in each component";
  const keHow =
    kind === "collision_1d"
      ? "formula: −½μ(1 − e²)(u₁ − u₂)², no cancellation near e = 1"
      : kind === "explosion_1d"
        ? "formula: ½m₁(v₁ − u)² + ½m₂(v₂ − u)², never negative"
        : "difference of the totals";
  const rows: [string, string, string, string][] = [
    [
      "Velocity v₁ after",
      `${vec(b1.v, two)} m/s`,
      kind === "collision_1d" ? ruleHow : "input",
      ruleBadge,
    ],
    ["Velocity v₂ after", `${vec(b2.v, two)} m/s`, ruleHow, ruleBadge],
    ["Total momentum before", `${vec(r.p_before, two)} kg m/s`, "formula: Σmu", SYLLABUS],
    ["Total momentum after", `${vec(r.p_after, two)} kg m/s`, "formula: Σmv", SYLLABUS],
    ["Kinetic energy before", `${formatSig(r.ke_before, 6)} J`, "formula: Σ½mu²", SYLLABUS],
    ["Kinetic energy after", `${formatSig(r.ke_after, 6)} J`, "formula: Σ½mv²", SYLLABUS],
    [
      "Change in kinetic energy",
      `${formatSig(r.ke_change, 6)} J`,
      keHow,
      kind === "collision_2d" ? SYLLABUS : EXTENSION,
    ],
    ["Impulse on body 2, J = Δp", `${vec(b2.impulse, two)} N s`, "formula: m₂(v₂ − u₂)", SYLLABUS],
    ["Impulse on body 1", `${vec(b1.impulse, two)} N s`, "formula: equal and opposite", SYLLABUS],
    [
      "Average force F = Δp/Δt",
      `${formatSig(r.pulse.average_force, 6)} N over ${formatSig(r.contact_time, 4)} s`,
      "formula: |J|/Δt",
      SYLLABUS,
    ],
    [
      "Peak force (half-sine pulse)",
      `${formatSig(r.pulse.peak_force, 6)} N`,
      "formula: π/2 × average, for this pulse shape",
      CHOICE,
    ],
    ["Centre-of-mass velocity", `${vec(r.com_velocity, two)} m/s`, "formula: Σmu/Σm", EXTENSION],
  ];
  return (
    <>
      <p className="note" data-testid="outcome">
        <strong>{OUTCOME_TEXT[r.outcome]}.</strong>
      </p>
      <div className="table-scroll">
        <table aria-label="Collision results">
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Value</th>
              <th>How it was obtained</th>
              <th>Scope</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value, how, badge]) => (
              <tr key={label}>
                <th scope="row">
                  <Maths text={label} />
                </th>
                <td>{value}</td>
                <td>
                  <Maths text={how} />
                </td>
                <td>
                  <Badge text={badge} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.notes.map((n) => (
        <p key={n} className="note" data-testid="run-note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={r} />
    </>
  );
}

/** Validation: the per-run identities, labelled as model identities (IB_FOUNDATIONS rule). */
export function FoundationsCollisionsValidation({ result }: Props) {
  return (
    <>
      <p className="note">
        <Badge text="Model identity, not a claim about real collisions" /> These checks test the
        arithmetic of the model; the physics is tested against hand-worked examples and exact
        fractions in the test suite.
      </p>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function FoundationsCollisionsAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}

export const FoundationsCollisionsCharts = memo(ChartsView);
