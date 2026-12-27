"use client";

import type { Data } from "plotly.js";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  getImpulseLibrary,
  type ImpulseLibraryEntry,
  type Nk3Parameters,
  runSensitivity,
  type SensitivityRequest,
  type SensitivityResponse,
} from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { type NumericFieldSpec, spec, validateField } from "@/lib/fields";
import { NK3_FIELDS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { SENSITIVITY_LESSON } from "@/lib/lessons/labEconomy";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Bench, BenchDetails } from "./Bench";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { IllustrativeNote } from "./IllustrativeNote";
import { useLesson } from "./Lesson";
import { Maths } from "./Maths";
import { NumberField } from "./NumberField";
import { PlotlyChart } from "./PlotlyChart";
import { Setting } from "./Setting";
import { type FieldsAsText, NO_FIELDS } from "./useFields";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

/** A reopened run's inputs, as typed text (except the choices). */
export interface SensitivityInputs {
  outcome: string;
  preset: string;
  persistence: string;
  horizon: string;
  delta: string;
  sweep_parameter: string;
  lower: string;
  upper: string;
  n_points: string;
}

type Param = SensitivityRequest["sweep_parameter"] & keyof Nk3Parameters;
type OutcomeId = NonNullable<SensitivityRequest["outcome"]>;

const OUTCOMES: [OutcomeId, string][] = [
  ["asymptotic_half_life", "Asymptotic half-life (periods)"],
  ["spectral_radius", "Spectral radius ρ(A) (how fast shocks die out)"],
  ["sacrifice_ratio", "Sacrifice ratio"],
  ["cumulative_output", "Cumulative output gap Σx"],
  ["cumulative_unemployment", "Cumulative unemployment gap Σũ"],
  ["inflation_long_run", "Long-run inflation gap π̃_∞ (permanent shocks only)"],
];
const PARAMS: [Param, string][] = [
  ["a", "a (rate sensitivity of spending)"],
  ["kappa", "κ (Phillips-curve slope)"],
  ["phi_pi", "φ_π (rate response to inflation)"],
  ["phi_x", "φ_x (rate response to the output gap)"],
  ["beta", "β (Okun coefficient)"],
];
const SHORT: Record<string, string> = {
  a: "a",
  kappa: "κ",
  phi_pi: "φ_π",
  phi_x: "φ_x",
  beta: "β",
  preset: "the shock",
};
/** On a graph a parameter goes by its name in the form, such as "Phillips slope κ". */
const named = (p: string) => NK3_FIELDS.find((f) => f.name === p)?.label ?? SHORT[p] ?? p;
// The parameters' own bounds, read from the API contract (the sweep must stay inside them).
const BOUNDS = Object.fromEntries(
  PARAMS.map(([p]) => {
    const f = spec("Nk3Parameters", p, p, "");
    return [p, [f.min ?? 0, f.max ?? 0] as const];
  }),
) as Record<Param, readonly [number, number]>;

const HORIZON = spec("SensitivityRequest", "horizon", "Horizon", "periods", {
  plain: "How many periods to follow.",
});
const DELTA = spec("SensitivityRequest", "delta", "Tornado change δ", "relative", {
  letter: "δ",
  plain: "How far each setting is moved down and up: 0.1 is 10%.",
});
const N_POINTS = spec("SensitivityRequest", "n_points", "Sweep points", "points", {
  plain: "How many values to try from the first to the last.",
});
const PERSISTENCE: NumericFieldSpec = {
  name: "persistence",
  label: "Shock persistence ρ",
  letter: "ρ",
  plain: "How much of the hit is left one period later.",
  unit: "",
  description: "Share of the shock left next period (persistent shocks only).",
  default: 0.5,
  min: 0,
  max: 0.95,
};
const rangeField = (name: "lower" | "upper", p: Param): NumericFieldSpec => ({
  name,
  label: name === "lower" ? "Sweep from" : "Sweep to",
  plain: name === "lower" ? "The smallest value to try." : "The largest value to try.",
  unit: "",
  description: `Within ${SHORT[p]}'s range ${BOUNDS[p][0]} to ${BOUNDS[p][1]}.`,
  default: name === "lower" ? BOUNDS[p][0] : BOUNDS[p][1],
  min: BOUNDS[p][0],
  max: BOUNDS[p][1],
});

// Low and high differ by colour and by label (never colour alone).
const LOW = "#2563eb";
const HIGH = "#c2410c";
const LINE = INK;
const EXACT = "#6b7280";

const show = (v: number | null | undefined) => (v == null ? "—" : formatSig(v, 6));

/**
 * Sensitivity analysis (roadmap 3.7): a one-at-a-time tornado of one outcome around the form's
 * parameters, and a sweep of one parameter with gaps where the model is unstable or the outcome
 * undefined.
 */
export function Nk3SensitivityPanel({
  parameters,
  initial,
  settings,
  economy = NO_FIELDS,
}: {
  parameters: Nk3Parameters;
  /** The fields that edit `parameters`, shown with the other settings. */
  settings?: ReactNode;
  /** The same fields, for the lesson. */
  economy?: FieldsAsText;
  initial?: SensitivityInputs;
}) {
  const [library, setLibrary] = useState<ImpulseLibraryEntry[]>([]);
  const [outcome, setOutcome] = useState<string>(initial?.outcome ?? "asymptotic_half_life");
  const [preset, setPreset] = useState(initial?.preset ?? "demand.one_off");
  const [persistence, setPersistence] = useState(initial?.persistence || "0.5");
  const [horizon, setHorizon] = useState(initial?.horizon ?? String(HORIZON.default));
  const [delta, setDelta] = useState(initial?.delta ?? String(DELTA.default));
  const [param, setParam] = useState<Param>((initial?.sweep_parameter as Param) ?? "kappa");
  const [lower, setLower] = useState(initial?.lower ?? String(BOUNDS.kappa[0]));
  const [upper, setUpper] = useState(initial?.upper ?? String(BOUNDS.kappa[1]));
  const [nPoints, setNPoints] = useState(initial?.n_points ?? String(N_POINTS.default));
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [result, setResult] = useState<SensitivityResponse | null>(null);
  useStartingRun("economy.nk3.sensitivity", "", setResult);

  useEffect(() => {
    let current = true;
    getImpulseLibrary()
      .then((entries) => {
        if (current) setLibrary(entries);
      })
      .catch((err: unknown) => {
        if (current) setLibraryError(err instanceof ApiError ? err.message : "Unexpected error");
      });
    return () => {
      current = false;
    };
  }, []);

  const entry = library.find((e) => e.id === preset);
  const cases = useMemo(
    () => [
      ...library.map((e) => ({ kind: e.id, label: e.name })),
      ...PARAMS.map(([kind, label]) => ({ kind, label })),
    ],
    [library],
  );
  const persistent = preset.endsWith(".persistent");
  const pField = {
    ...PERSISTENCE,
    max: preset === "cost_push.persistent" ? 0.9 : 0.95,
  };
  const pError = persistent ? validateField(pField, persistence) : null;
  const hError = validateField(HORIZON, horizon);
  const dError = validateField(DELTA, delta);
  const nError = validateField(N_POINTS, nPoints);
  const loError = validateField(rangeField("lower", param), lower);
  const hiError =
    validateField(rangeField("upper", param), upper) ??
    (!loError && Number(upper) <= Number(lower) ? "Must be above the start" : null);
  const outcomeError =
    outcome === "inflation_long_run" && !preset.endsWith(".permanent")
      ? "Long-run inflation needs a permanent shock: after a temporary one it is 0 for every parameter value."
      : null;
  const invalid = !!(pError || hError || dError || nError || loError || hiError || outcomeError);
  const paramsOk = Object.values(parameters).every((v) => Number.isFinite(v));

  function chooseParam(p: Param) {
    // A new parameter has its own range: start from all of it (plan, slice 3).
    setParam(p);
    setLower(String(BOUNDS[p][0]));
    setUpper(String(BOUNDS[p][1]));
  }

  const body = (): SensitivityRequest => ({
    parameters,
    outcome: outcome as OutcomeId,
    preset: preset as SensitivityRequest["preset"],
    persistence: persistent ? Number(persistence) : null,
    horizon: Number(horizon),
    delta: Number(delta),
    sweep_parameter: param,
    lower: Number(lower),
    upper: Number(upper),
    n_points: Number(nPoints),
  });

  // A shown result can outlive its inputs (the form's parameters included): say so.
  const currentKey = JSON.stringify(keyOf(body()));
  const [error, setError] = useRefusal(currentKey);
  const stale = result !== null && JSON.stringify(keyOf(result)) !== currentKey;

  const lesson = useLesson({
    plan: SENSITIVITY_LESSON,
    defaults: {
      outcome: "asymptotic_half_life",
      preset: "demand.one_off",
      persistence: "0.5",
      horizon: String(HORIZON.default),
      delta: String(DELTA.default),
      sweep_parameter: "kappa",
      n_points: String(N_POINTS.default),
      ...economy.defaults,
    },
    values: {
      outcome,
      preset,
      persistence,
      horizon,
      delta,
      sweep_parameter: param,
      n_points: nPoints,
      ...economy.values,
    },
    fill: (v) => {
      setOutcome(v.outcome ?? "asymptotic_half_life");
      setPreset(v.preset ?? "demand.one_off");
      setPersistence(v.persistence ?? "0.5");
      setHorizon(v.horizon ?? String(HORIZON.default));
      setDelta(v.delta ?? String(DELTA.default));
      // Its range comes along, so the range is not a change of its own.
      chooseParam((v.sweep_parameter ?? "kappa") as Param);
      setNPoints(v.n_points ?? String(N_POINTS.default));
      economy.fill(v);
    },
    result,
    stale,
  });

  async function run() {
    setTouched(true);
    if (invalid) {
      setError(null);
      return;
    }
    if (!paramsOk) {
      setError("Fix the economy and policy rule settings first.");
      return;
    }
    setRunning(true);
    setError(null);
    setLibraryError(null); // the run doesn't need the library
    try {
      setResult(await runSensitivity({ ...body(), ...lesson.unsaved }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section aria-label="Sensitivity">
      <Bench
        tryThis={TRY_THIS.sensitivity}
        run={result}
        lesson={lesson}
        cases={cases}
        stale={stale}
        empty="Choose an outcome and run. The settings are ranked by how much each one changes it."
        action={
          <button type="button" onClick={run} disabled={running}>
            {running ? "Running…" : "Run sensitivity"}
          </button>
        }
        error={error ?? libraryError}
        controls={
          <>
            <Setting name="outcome" plain="What you want to explain.">
              <label htmlFor="sens-outcome">Outcome</label>
              <select
                id="sens-outcome"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              >
                {OUTCOMES.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </Setting>
            <Setting name="preset" plain="What hits the economy, in period 0.">
              <label htmlFor="sens-preset">Shock</label>
              <select
                id="sens-preset"
                value={preset}
                title={entry?.description}
                onChange={(e) => setPreset(e.target.value)}
              >
                {library.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Setting>
            {touched && outcomeError && (
              <p className="field-error" role="alert">
                {outcomeError}
              </p>
            )}
            {persistent && (
              <NumberField
                field={pField}
                value={persistence}
                error={touched ? pError : null}
                onChange={setPersistence}
                idPrefix="sens-"
              />
            )}
            <NumberField
              field={HORIZON}
              value={horizon}
              error={touched ? hError : null}
              onChange={setHorizon}
              idPrefix="sens-"
            />
            <NumberField
              field={DELTA}
              value={delta}
              error={touched ? dError : null}
              onChange={setDelta}
              idPrefix="sens-"
            />
            <Setting name="sweep_parameter" plain="The one setting to try many values of.">
              <label htmlFor="sens-param">Parameter to sweep</label>
              <select
                id="sens-param"
                value={param}
                onChange={(e) => chooseParam(e.target.value as Param)}
              >
                {PARAMS.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </Setting>
            <NumberField
              field={rangeField("lower", param)}
              value={lower}
              error={touched ? loError : null}
              onChange={setLower}
              idPrefix="sens-"
            />
            <NumberField
              field={rangeField("upper", param)}
              value={upper}
              error={touched ? hiError : null}
              onChange={setUpper}
              idPrefix="sens-"
            />
            <NumberField
              field={N_POINTS}
              value={nPoints}
              error={touched ? nError : null}
              onChange={setNPoints}
              idPrefix="sens-"
            />
            {settings}
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="sens-stale">
                These results are for earlier inputs. Run again to update them.
              </p>
            )}
            <SensitivityResults result={result} />
          </div>
        )}
      </Bench>
    </section>
  );
}

// Key order differs between the form and the response, so compare parameters as sorted pairs.
const keyOf = (r: SensitivityRequest | SensitivityResponse) => ({
  parameters: Object.keys(r.parameters ?? {})
    .sort()
    .map((k) => [k, (r.parameters as Nk3Parameters)[k as keyof Nk3Parameters]]),
  rest: [
    r.outcome,
    r.preset,
    r.persistence ?? null,
    r.horizon,
    r.delta,
    r.sweep_parameter,
    r.lower,
    r.upper,
    r.n_points,
  ],
});

function SensitivityResults({ result }: { result: SensitivityResponse }) {
  const base = result.base_value;
  const unit = result.outcome_unit;
  const p = result.sweep_parameter;
  const label = result.outcome_label;

  const tornado = useMemo(() => {
    if (base == null) return null;
    // Rank 1 at the top: Plotly draws the first category at the bottom, so reverse.
    const rows = [...result.tornado].reverse();
    const y = rows.map((r) => `${named(r.parameter)}${r.tied ? " (tied)" : ""}`);
    // `base` (bars start at the base value) is a Plotly bar option missing from its types.
    const side = (which: "low" | "high"): Data =>
      ({
        type: "bar",
        orientation: "h",
        y,
        x: rows.map((r) => (r[which] == null ? null : (r[which] as number) - base)),
        base: base,
        name:
          which === "low"
            ? `Setting lowered (× ${formatSig(1 - result.delta)})`
            : `Setting raised (× ${formatSig(1 + result.delta)})`,
        marker: { color: which === "low" ? LOW : HIGH },
        text: rows.map((r) => (r[which] == null ? "" : which === "low" ? "low" : "high")),
        textposition: "inside",
      }) as Data;
    return (
      <PlotlyChart
        title={`Tornado: ${label}`}
        data={[side("low"), side("high")]}
        layout={{
          // Side by side, so both bars show when both sides fall on the same side of the base.
          barmode: "group",
          xaxis: { title: { text: `${label} (${unit})` } },
          yaxis: { automargin: true },
        }}
      />
    );
  }, [result, base, label, unit]);

  const sweep = useMemo(() => {
    const s = result.sweep;
    const data: Data[] = [
      {
        x: s.values,
        y: s.outcome.map((v) => (v == null ? null : v)),
        name: "Computed",
        mode: "lines+markers",
        connectgaps: false,
        line: { color: LINE },
        marker: { size: 4 },
      },
    ];
    if (s.exact) {
      data.push({
        x: s.values,
        y: s.exact.map((v, i) => (s.outcome[i] == null || v == null ? null : v)),
        name: "Exact formula",
        mode: "lines",
        connectgaps: false,
        line: { color: EXACT, dash: "dash" },
      });
    }
    for (const [ex, name, color] of [
      [result.minimum, "Lowest", LOW],
      [result.maximum, "Highest", HIGH],
    ] as const) {
      if (ex.at != null && ex.value != null) {
        data.push({
          x: [ex.at],
          y: [ex.value],
          name: `${name}${ex.refined ? " (refined)" : ""}`,
          mode: "markers",
          marker: { color, size: 10, symbol: name === "Lowest" ? "triangle-down" : "triangle-up" },
        });
      }
    }
    return (
      <PlotlyChart
        title={`Sweep of ${SHORT[p]}: ${label}`}
        data={data}
        layout={{
          xaxis: { title: { text: `${named(p)} (the rest stay as set)` } },
          yaxis: { title: { text: `${label}<br>(${unit})` } },
          shapes: [
            {
              type: "line",
              x0: result.parameters[p as Param],
              x1: result.parameters[p as Param],
              yref: "paper",
              y0: 0,
              y1: 1,
              line: { color: EXACT, dash: "dot", width: 1 },
            },
          ],
        }}
      />
    );
  }, [result, p, label, unit]);

  const gaps = result.sweep.reasons.filter((r) => r != null);
  const firstGap = gaps[0];

  return (
    <>
      <GraphTabs>
        <Graph name="Tornado">
          {tornado ?? (
            <p className="note">
              The base value is undefined, so no tornado can be drawn around it.
            </p>
          )}
          {tornado && <p className="note">Each bar starts at the value your settings give.</p>}
        </Graph>
        <Graph name="Sweep">{sweep}</Graph>
      </GraphTabs>
      <IllustrativeNote note={result.illustrative_note} />
      <BenchDetails checks={result.checks}>
        <p className="note" data-testid="sens-base">
          {label} at the form&apos;s parameters (computed):{" "}
          {base == null ? `undefined (${result.base_reason ?? "no reason given"})` : show(base)}{" "}
          {base == null ? "" : unit}. It depends on:{" "}
          <Maths text={result.uses.map((u) => SHORT[u] ?? u).join(", ")} />.
          {result.closed_form && (
            <>
              {" "}
              Exact closed form: <Maths text={result.closed_form} />.
            </>
          )}
        </p>
        <div className="table-scroll">
          <table aria-label="Tornado values">
            <caption>
              Each parameter at (1 − {result.delta}) and (1 + {result.delta}) times its base, the
              others at the base; ranked by swing (computed). Clamped values stay inside the
              parameter&apos;s range.
            </caption>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Parameter</th>
                <th scope="col">Low value</th>
                <th scope="col">High value</th>
                <th scope="col">Outcome at low</th>
                <th scope="col">Outcome at high</th>
                <th scope="col">Swing</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {result.tornado.map((r) => (
                <tr key={r.parameter} data-testid={`tornado-row-${r.parameter}`}>
                  <td>{r.rank}</td>
                  <th scope="row">
                    {SHORT[r.parameter]}
                    {r.tied ? " (tied)" : ""}
                  </th>
                  <td>
                    {show(r.low_parameter_value)}
                    {r.low_clamped ? " (clamped)" : ""}
                  </td>
                  <td>
                    {show(r.high_parameter_value)}
                    {r.high_clamped ? " (clamped)" : ""}
                  </td>
                  <td title={r.low_reason ?? undefined}>{show(r.low)}</td>
                  <td title={r.high_reason ?? undefined}>{show(r.high)}</td>
                  <td>{show(r.swing)}</td>
                  <td>{r.note ?? r.low_reason ?? r.high_reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {firstGap && (
          <p className="note" data-testid="sens-gaps">
            {result.summary.undefined_points} of {result.n_points} sweep points are gaps; for
            example: <Maths text={firstGap} />.
          </p>
        )}
        <ul>
          {(
            [
              ["Lowest", result.minimum, "sens-minimum"],
              ["Highest", result.maximum, "sens-maximum"],
            ] as const
          ).map(([name, ex, id]) => (
            <li key={id} data-testid={id}>
              {name}: {show(ex.value)} at {SHORT[p]} = {show(ex.at)}{" "}
              {ex.refined
                ? "(refined between grid points with Brent's method)"
                : `(grid point${ex.reason ? `: ${ex.reason}` : ""})`}
            </li>
          ))}
        </ul>
        {result.interior_peaks > 1 && (
          <p className="note">
            The sweep turns {result.interior_peaks} times inside the range, so the lowest and
            highest values found are local: another may lie between grid points elsewhere.
          </p>
        )}
        <CsvDownloads response={result} />
        <h3>Assumptions</h3>
        <ul>
          {result.assumptions
            .filter((a) => ["one_at_a_time", "sweep_grid", "unit_shock"].includes(a.id))
            .map((a) => (
              <li key={a.id}>
                <Maths text={a.statement} />
              </li>
            ))}
        </ul>
        <p className="note">
          <Maths text={result.method_note} />
        </p>
        <ChecksTable checks={result.checks} />
      </BenchDetails>
    </>
  );
}
