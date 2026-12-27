"use client";

import type { Data } from "plotly.js";
import { type ReactNode, useMemo, useState } from "react";

import {
  ApiError,
  type MonteCarloRequest,
  type MonteCarloResponse,
  type RandomShockSpec,
  type Nk3Parameters,
  runMonteCarlo,
} from "@/lib/api/client";
import { type NumericFieldSpec, spec, validateField } from "@/lib/fields";
import { NK3_TABS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { MONTE_CARLO_LESSON } from "@/lib/lessons/labEconomy";
import { removeRow } from "@/lib/workspace/keepFocus";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { Bench, BenchDetails } from "./Bench";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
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

/** One random shock as typed (text), and a reopened run's inputs. */
export interface RandomShockValues {
  kind: string;
  persistence: string;
  sigma: string;
}
export interface MonteCarloInputs {
  shocks: RandomShockValues[];
  horizon: string;
  n_paths: string;
  seed: string;
}

const KINDS = [
  ["demand", "Demand"],
  ["fiscal", "Fiscal"],
  ["monetary", "Monetary"],
  ["cost_push", "Cost-push"],
] as const;
const CASES = KINDS.map(([kind, label]) => ({ kind, label }));
const MAX_SHOCKS = 4;
const MAX_SEED = 2 ** 53 - 1; // mirrored from the server (JavaScript's safe range)
const MAX_WORK = 1_000_000; // horizon × paths, mirrored from the server (plan D8)
const DEFAULT_SHOCK: RandomShockValues = { kind: "demand", persistence: "0.8", sigma: "1" };

const HORIZON = spec("MonteCarloRequest", "horizon", "Horizon", "periods", {
  plain: "How many periods to follow.",
});
const N_PATHS = spec("MonteCarloRequest", "n_paths", "Number of paths N", "paths", {
  letter: "N",
  plain: "How many possible futures to work out.",
});
const SEED: NumericFieldSpec = {
  name: "seed",
  label: "Seed",
  plain: "The same number gives the same luck.",
  unit: "",
  description: "The same seed gives the same paths. Whole number from 0 to 2⁵³ − 1.",
  default: 12345,
  min: 0,
  max: MAX_SEED,
};
const rhoField = (kind: string, i: number): NumericFieldSpec => ({
  name: `persistence-${i}`,
  label: `Persistence ρ (shock ${i + 1})`,
  letter: "ρ",
  plain: "How much of each hit is left one period later.",
  unit: "",
  description: "Share of last period's shock still present.",
  default: 0.8,
  min: 0,
  max: kind === "cost_push" ? 0.9 : 0.95,
});
const sigmaField = (i: number): NumericFieldSpec => ({
  name: `sigma-${i}`,
  label: `Standard deviation σ (shock ${i + 1})`,
  letter: "σ",
  plain: "How big a typical hit is.",
  unit: "units of its kind",
  description: "Size of each period's new random draw (10⁻⁶ to 10).",
  default: 1,
  min: 0.000001,
  max: 10,
});

/** A shock's settings under the names its fields have. */
const asRow = (s: RandomShockValues, i: number): Record<string, string> => ({
  [`kind-${i}`]: s.kind,
  [`persistence-${i}`]: s.persistence,
  [`sigma-${i}`]: s.sigma,
});

const SERIES = [
  ["output_gap", "Output gap x", "Output gap (log points, about % if small)"],
  ["inflation_gap", "Inflation gap π̃", "Inflation gap (percentage points per period)"],
  ["rate_gap", "Real-rate gap r̃", "Real-rate gap (percentage points per period)"],
  ["unemployment_gap", "Unemployment gap ũ", "Unemployment gap (percentage points)"],
] as const;

const BAND = "rgba(37, 99, 235, 0.15)";
const BAND_INNER = "rgba(37, 99, 235, 0.30)";
const MEDIAN = "#1d4ed8";
const EXACT = "#b45309";
const SAMPLE = "rgba(100, 116, 139, 0.6)";

const isWhole = (s: string) => /^\d+$/.test(s.trim());

/**
 * Monte Carlo of the NK model (roadmap 3.6): random AR(1) shocks from a recorded seed, with
 * fan charts of the estimates beside the exact Gaussian band, using the NK form's parameters.
 */
export function Nk3MonteCarloPanel({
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
  initial?: MonteCarloInputs;
}) {
  const [shocks, setShocks] = useState<RandomShockValues[]>(initial?.shocks ?? [DEFAULT_SHOCK]);
  const [horizon, setHorizon] = useState(initial?.horizon ?? String(HORIZON.default));
  const [nPaths, setNPaths] = useState(initial?.n_paths ?? String(N_PATHS.default));
  const [seed, setSeed] = useState(initial?.seed ?? String(SEED.default));
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<MonteCarloResponse | null>(null);
  useStartingRun("economy.nk3.monte_carlo", "", setResult);

  const shockErrors = shocks.map((s, i) => ({
    persistence: validateField(rhoField(s.kind, i), s.persistence),
    sigma: validateField(sigmaField(i), s.sigma),
  }));
  const kinds = shocks.map((s) => s.kind);
  const duplicate = new Set(kinds).size !== kinds.length;
  const hError = validateField(HORIZON, horizon);
  const nError = validateField(N_PATHS, nPaths);
  const seedError = validateField(SEED, seed) ?? (isWhole(seed) ? null : "Must be a whole number.");
  const workError =
    !hError && !nError && Number(horizon) * Number(nPaths) > MAX_WORK
      ? `Horizon × paths must be at most ${MAX_WORK.toLocaleString("en")}: lower one of them.`
      : null;
  const paramsOk = Object.values(parameters).every((v) => Number.isFinite(v));
  const invalid =
    duplicate ||
    !!hError ||
    !!nError ||
    !!seedError ||
    !!workError ||
    shockErrors.some((e) => e.persistence || e.sigma);

  const update = (i: number, patch: Partial<RandomShockValues>) =>
    setShocks((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  // A shown result can outlive its inputs (the form's parameters included): say so, never hide it.
  const currentKey = JSON.stringify({
    parameters: sorted(parameters),
    shocks: shocks.map((s) => [s.kind, Number(s.persistence), Number(s.sigma)]),
    horizon: Number(horizon),
    n_paths: Number(nPaths),
    seed: Number(seed),
  });
  const [error, setError] = useRefusal(currentKey);
  const stale = result !== null && JSON.stringify(inputsOf(result)) !== currentKey;

  const lesson = useLesson({
    plan: MONTE_CARLO_LESSON,
    defaults: {
      ...asRow(DEFAULT_SHOCK, 0),
      horizon: String(HORIZON.default),
      n_paths: String(N_PATHS.default),
      seed: String(SEED.default),
      ...economy.defaults,
    },
    values: {
      ...Object.assign({}, ...shocks.map(asRow)),
      horizon,
      n_paths: nPaths,
      seed,
      ...economy.values,
    },
    fill: (v) => {
      const from = (name: string, usual: string) => v[name] ?? usual;
      setShocks([
        {
          kind: from("kind-0", DEFAULT_SHOCK.kind),
          persistence: from("persistence-0", DEFAULT_SHOCK.persistence),
          sigma: from("sigma-0", DEFAULT_SHOCK.sigma),
        },
      ]);
      setHorizon(from("horizon", String(HORIZON.default)));
      setNPaths(from("n_paths", String(N_PATHS.default)));
      setSeed(from("seed", String(SEED.default)));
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
    try {
      const body: MonteCarloRequest = {
        parameters,
        shocks: shocks.map((s) => ({
          kind: s.kind as RandomShockSpec["kind"],
          persistence: Number(s.persistence),
          sigma: Number(s.sigma),
        })),
        horizon: Number(horizon),
        n_paths: Number(nPaths),
        seed: Number(seed),
        ...lesson.unsaved,
      };
      setResult(await runMonteCarlo(body));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section aria-label="Monte Carlo">
      <Bench
        tryThis={TRY_THIS.monteCarlo}
        run={result}
        lesson={lesson}
        cases={CASES}
        stale={stale}
        empty="Set the random shocks and run. The spread of paths appears here as a fan."
        action={
          <button type="button" onClick={run} disabled={running}>
            {running ? "Running…" : "Run Monte Carlo"}
          </button>
        }
        error={error}
        controls={
          <>
            {shocks.map((s, i) => (
              <fieldset key={i} className="shock-row">
                <legend>Random shock {i + 1}</legend>
                <Setting name={`kind-${i}`} plain="What keeps hitting the economy.">
                  <label htmlFor={`mc-kind-${i}`}>Kind (shock {i + 1})</label>
                  <select
                    id={`mc-kind-${i}`}
                    value={s.kind}
                    onChange={(e) => update(i, { kind: e.target.value })}
                  >
                    {KINDS.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Setting>
                <NumberField
                  field={rhoField(s.kind, i)}
                  value={s.persistence}
                  error={touched ? (shockErrors[i]?.persistence ?? null) : null}
                  onChange={(v) => update(i, { persistence: v })}
                  idPrefix="mc-"
                />
                <NumberField
                  field={sigmaField(i)}
                  value={s.sigma}
                  error={touched ? (shockErrors[i]?.sigma ?? null) : null}
                  onChange={(v) => update(i, { sigma: v })}
                  idPrefix="mc-"
                />
                {shocks.length > 1 && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={(e) =>
                      removeRow(e.currentTarget, () =>
                        setShocks((prev) => prev.filter((_, j) => j !== i)),
                      )
                    }
                  >
                    Remove shock {i + 1}
                  </button>
                )}
              </fieldset>
            ))}
            {shocks.length < MAX_SHOCKS && (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setShocks((prev) => [
                    ...prev,
                    {
                      ...DEFAULT_SHOCK,
                      kind: KINDS.find(([k]) => !prev.some((s) => s.kind === k))?.[0] ?? "demand",
                    },
                  ])
                }
              >
                Add a random shock
              </button>
            )}
            {touched && duplicate && (
              <p className="field-error" role="alert">
                Each kind may appear once: merge the shocks of the same kind.
              </p>
            )}
            <NumberField
              field={N_PATHS}
              value={nPaths}
              error={touched ? nError : null}
              onChange={setNPaths}
              idPrefix="mc-"
            />
            <NumberField
              field={HORIZON}
              value={horizon}
              error={touched ? hError : null}
              onChange={setHorizon}
              idPrefix="mc-"
            />
            <NumberField
              field={SEED}
              value={seed}
              error={touched ? seedError : null}
              onChange={setSeed}
              idPrefix="mc-"
            />
            <button
              type="button"
              className="secondary"
              onClick={() => setSeed(String(Math.floor(Math.random() * (MAX_SEED + 1))))}
            >
              New seed
            </button>
            {touched && workError && (
              <p className="field-error" role="alert">
                {workError}
              </p>
            )}
            {settings}
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="mc-stale">
                These results are for earlier inputs. Run again to update them.
              </p>
            )}
            <MonteCarloResults result={result} />
          </div>
        )}
      </Bench>
    </section>
  );
}

// Key order differs between the form and the response, so compare parameters as sorted pairs.
const sorted = (p: Nk3Parameters) =>
  Object.keys(p)
    .sort()
    .map((k) => [k, p[k as keyof Nk3Parameters]]);

const inputsOf = (r: MonteCarloResponse) => ({
  parameters: sorted(r.parameters),
  shocks: r.shocks.map((s) => [s.kind, s.persistence, s.sigma]),
  horizon: r.horizon,
  n_paths: r.n_paths,
  seed: r.seed,
});

function MonteCarloResults({ result }: { result: MonteCarloResponse }) {
  const tag = `Monte Carlo estimate (N ${result.n_paths}, seed ${result.seed})`;
  const charts = useMemo(
    () =>
      SERIES.map(([key, title, unit]) => {
        const b = result.series[key];
        const x = result.periods;
        if (!b) return null;
        const samples: Data[] = (result.sample_paths[key] ?? []).map((y, i) => ({
          x,
          y,
          name: i === 0 ? "Five possible futures" : `Possible future ${i + 1}`,
          showlegend: i === 0,
          legendgroup: "samples",
          mode: "lines",
          line: { color: SAMPLE, width: 1 },
        }));
        const data: Data[] = [
          { x, y: b.q05, name: "5 %", mode: "lines", line: { width: 0 }, showlegend: false },
          {
            x,
            y: b.q95,
            name: "9 in 10 futures (from the runs)",
            mode: "lines",
            fill: "tonexty",
            fillcolor: BAND,
            line: { width: 0 },
          },
          { x, y: b.q25, name: "25 %", mode: "lines", line: { width: 0 }, showlegend: false },
          {
            x,
            y: b.q75,
            name: "Half of all futures (from the runs)",
            mode: "lines",
            fill: "tonexty",
            fillcolor: BAND_INNER,
            line: { width: 0 },
          },
          {
            x,
            y: b.q50,
            name: "Middle future (from the runs)",
            mode: "lines",
            line: { color: MEDIAN },
          },
          ...samples,
          {
            x,
            y: b.exact_upper_90,
            name: "9 in 10 futures (exact)",
            mode: "lines",
            legendgroup: "exact",
            line: { color: EXACT, dash: "dash" },
          },
          {
            x,
            y: b.exact_lower_90,
            name: "9 in 10 futures (exact, lower)",
            showlegend: false,
            legendgroup: "exact",
            mode: "lines",
            line: { color: EXACT, dash: "dash" },
          },
        ];
        return (
          <Graph key={key} name={NK3_TABS[key]}>
            <PlotlyChart
              title={title}
              data={data}
              layout={{
                xaxis: { title: { text: "Period" } },
                yaxis: { title: { text: unit } },
              }}
            />
          </Graph>
        );
      }),
    [result],
  );
  const s = result.summary;
  const n = result.n_paths;

  return (
    <>
      <GraphTabs>{charts}</GraphTabs>
      <IllustrativeNote note={result.illustrative_note} />
      <p className="note" data-testid="mc-tag">
        Shaded bands and the median are a {tag}. Dashed lines are exact (the model&apos;s Gaussian
        band). Bands are pointwise: at each period about 90 % of paths lie inside the 90 % band, but
        far fewer than 90 % of whole paths stay inside it at every period.
      </p>
      <BenchDetails checks={result.checks}>
        <div className="table-scroll">
          <table aria-label="Final period: estimates and exact values">
            <caption>
              Period {result.horizon}. Estimates come from N = {n} paths with seed {result.seed} and
              change with the seed; exact values do not.
            </caption>
            <thead>
              <tr>
                <th scope="col">Series</th>
                <th scope="col">Mean (estimate)</th>
                <th scope="col">Mean (exact)</th>
                <th scope="col">sd (estimate)</th>
                <th scope="col">sd (exact)</th>
                <th scope="col">5 % / 95 % (estimate)</th>
                <th scope="col">Inside exact 90 % band (estimate)</th>
              </tr>
            </thead>
            <tbody>
              {SERIES.map(([key, label]) => {
                const f = s[key];
                return (
                  <tr key={key}>
                    <th scope="row">
                      <Maths text={label} />
                    </th>
                    <td data-testid={`mc-${key}-mean`}>{formatSig(f.mc_mean, 6)}</td>
                    <td>0</td>
                    <td data-testid={`mc-${key}-sd`}>{formatSig(f.mc_sd, 6)}</td>
                    <td data-testid={`mc-${key}-exact-sd`}>{formatSig(f.exact_sd, 6)}</td>
                    <td>
                      {formatSig(f.mc_q05, 6)} / {formatSig(f.mc_q95, 6)}
                    </td>
                    <td>
                      {f.coverage_90_count} of {n} ({formatSig((100 * f.coverage_90_count) / n, 4)}{" "}
                      %)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <CsvDownloads response={result} />
        <p className="note">
          Generator: {result.generator}; draws: {result.draw_order}; NumPy {result.numpy_version}.{" "}
          <Maths text={result.method_note} />
        </p>
        <h3>Equations</h3>
        <EquationsList equations={result.equations} />
        <h3>Checks for this run</h3>
        <ChecksTable checks={result.checks} />
      </BenchDetails>
    </>
  );
}
