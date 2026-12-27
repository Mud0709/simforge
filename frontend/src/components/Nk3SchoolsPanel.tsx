"use client";

import type { Data } from "plotly.js";
import { useEffect, useMemo, useState } from "react";

import {
  ApiError,
  getImpulseLibrary,
  type ImpulseLibraryEntry,
  runSchools,
  type SchoolResult,
  type SchoolsRequest,
  type SchoolsResponse,
} from "@/lib/api/client";
import { type NumericFieldSpec, spec, validateField } from "@/lib/fields";
import { NK3_TABS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { SCHOOLS_LESSON } from "@/lib/lessons/labEconomy";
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
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

/** Inputs a reopened run brings back to the panel (as typed text, except the preset). */
export interface SchoolsInputs {
  preset: string;
  persistence: string;
  horizon: string;
}

const DEFAULT_PRESET = "demand.one_off";
const COST_PUSH_PERSISTENCE_CAP = 0.9; // 3.3 D3, mirrored from the server
const PERSISTENCE_CAP = 0.95; // 3.4 D2, mirrored from the server

const HORIZON = spec("SchoolsRequest", "horizon", "Horizon", "periods", {
  plain: "How many periods to follow.",
});
const persistenceField = (kind: string): NumericFieldSpec => ({
  name: "persistence",
  label: "Persistence ρ",
  letter: "ρ",
  plain: "How much of the hit is left one period later.",
  unit: "",
  description: "How much of the shock is left the next period (0 to the cap).",
  default: 0.5,
  min: 0,
  max: kind === "cost_push" ? COST_PUSH_PERSISTENCE_CAP : PERSISTENCE_CAP,
});

const SERIES = [
  ["output_gap", "Output gap x", "Output gap (log points, about % if small)"],
  ["inflation_gap", "Inflation gap π̃", "Inflation gap (percentage points per period)"],
  ["rate_gap", "Real-rate gap r̃", "Real-rate gap (percentage points per period)"],
  ["unemployment_gap", "Unemployment gap ũ", "Unemployment gap (percentage points)"],
] as const;

// Plan D5: equal-weight colours (similar lightness, no "best" highlight) and a dash per set,
// so the sets stay apart without colour.
const STYLE: Record<string, { color: string; dash: "solid" | "dash" | "dot" }> = {
  keynesian: { color: "#2563eb", dash: "solid" },
  monetarist: { color: "#c2410c", dash: "dash" },
  new_classical: { color: "#047857", dash: "dot" },
};

const dash = (v: number | null | undefined) => (v == null ? "—" : formatSig(v, 6));

/**
 * Schools of thought (roadmap 3.5): one library shock traced under three fixed, stylised
 * parameter sets of the NK model, side by side, framed as "what follows if you assume this".
 */
export function Nk3SchoolsPanel({ initial }: { initial?: SchoolsInputs }) {
  const [library, setLibrary] = useState<ImpulseLibraryEntry[]>([]);
  const [preset, setPreset] = useState(initial?.preset ?? "");
  const [persistence, setPersistence] = useState(initial?.persistence || "0.5");
  const [horizon, setHorizon] = useState(initial?.horizon ?? String(HORIZON.default));
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [result, setResult] = useState<SchoolsResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getImpulseLibrary()
      .then((entries) => {
        if (!current) return;
        setLibrary(entries);
        setPreset((p) =>
          entries.some((e) => e.id === p)
            ? p
            : ((entries.find((e) => e.id === DEFAULT_PRESET) ?? entries[0])?.id ?? ""),
        );
      })
      .catch((err: unknown) => {
        if (current) setLibraryError(err instanceof ApiError ? err.message : "Unexpected error");
      });
    return () => {
      current = false;
    };
  }, []);

  const entry = library.find((e) => e.id === preset);
  const cases = useMemo(() => library.map((e) => ({ kind: e.id, label: e.name })), [library]);
  const persistent = entry?.profile === "persistent";
  const pField = persistenceField(entry?.kind ?? "");
  const pError = persistent ? validateField(pField, persistence) : null;
  const hError = validateField(HORIZON, horizon);
  const body: SchoolsRequest | null = entry
    ? {
        preset: entry.id,
        persistence: persistent ? Number(persistence) : null,
        horizon: Number(horizon),
      }
    : null;
  // A shown result can outlive its inputs: say so, never hide it.
  const bodyKey = JSON.stringify(body);
  const [error, setError] = useRefusal(bodyKey);
  // The settings the page opened on. The form can be edited before the library arrives, and the
  // starting run belongs to these, not to the edits.
  const [openingKey] = useState(() =>
    JSON.stringify({ preset: DEFAULT_PRESET, persistence: null, horizon: Number(horizon) }),
  );
  useStartingRun("economy.nk3.schools", openingKey, setResult, setResultKey, body !== null);
  const stale = result !== null && resultKey !== bodyKey;

  const lesson = useLesson({
    plan: SCHOOLS_LESSON,
    defaults: { preset: DEFAULT_PRESET, persistence: "0.5", horizon: String(HORIZON.default) },
    values: { preset, persistence, horizon },
    fill: (v) => {
      setPreset(v.preset ?? DEFAULT_PRESET);
      setPersistence(v.persistence ?? "0.5");
      setHorizon(v.horizon ?? String(HORIZON.default));
    },
    result,
    stale,
  });

  async function run() {
    setTouched(true);
    if (!body || pError || hError) return;
    setRunning(true);
    setError(null);
    try {
      setResult(await runSchools({ ...body, ...lesson.unsaved }));
      setResultKey(bodyKey);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section aria-label="Schools of thought">
      <p className="note" data-testid="schools-framing">
        Schools of thought here are assumption sets: what follows if you assume this. Each is one
        stylised parameter set inside a New Keynesian model, with the same policy rule; they say
        nothing about which school is right.
      </p>
      <Bench
        tryThis={TRY_THIS.schools}
        run={result}
        lesson={lesson}
        cases={cases}
        stale={stale}
        empty="Pick a shock and compare. The three sets are drawn together, one graph per gap."
        action={
          <button type="button" onClick={run} disabled={running || !entry}>
            {running ? "Running…" : "Compare the three sets"}
          </button>
        }
        error={error ?? libraryError}
        controls={
          <>
            <Setting name="preset" plain="What hits the economy, in period 0.">
              <label htmlFor="schools-preset">Shock for the three sets</label>
              <select
                id="schools-preset"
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
            {persistent && (
              <NumberField
                field={pField}
                value={persistence}
                error={touched ? pError : null}
                onChange={setPersistence}
                idPrefix="schools-"
              />
            )}
            <NumberField
              field={HORIZON}
              value={horizon}
              error={touched ? hError : null}
              onChange={setHorizon}
              idPrefix="schools-"
            />
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="schools-stale">
                These results are for earlier inputs. Run again to update them.
              </p>
            )}
            <SchoolsResults result={result} />
          </div>
        )}
      </Bench>
    </section>
  );
}

function SchoolsResults({ result }: { result: SchoolsResponse }) {
  const charts = useMemo(
    () =>
      SERIES.map(([key, title, unit]) => {
        const data: Data[] = result.schools.map((s) => ({
          x: result.lags,
          y: s[key],
          name: s.name,
          mode: "lines",
          line: { color: STYLE[s.id]?.color, dash: STYLE[s.id]?.dash, width: 2 },
        }));
        return (
          <Graph key={key} name={NK3_TABS[key]}>
            <PlotlyChart
              title={title}
              data={data}
              layout={{
                xaxis: { title: { text: "Periods after the shock starts" } },
                yaxis: { title: { text: unit } },
              }}
            />
          </Graph>
        );
      }),
    [result],
  );

  return (
    <>
      <GraphTabs>{charts}</GraphTabs>
      <IllustrativeNote note={result.illustrative_note} />
      <BenchDetails checks={result.schools.flatMap((x) => x.checks)}>
        <SetsTable schools={result.schools} />
        <MetricsTable result={result} />
        <CsvDownloads response={result} />
        <p className="note" data-testid="schools-framing-result">
          {result.framing_note}
        </p>
        <h3>Shared assumptions</h3>
        <ul>
          {result.assumptions
            .filter((a) => ["common_rule", "shared_phillips_curve", "stylised_sets"].includes(a.id))
            .map((a) => (
              <li key={a.id}>
                <Maths text={a.statement} />
              </li>
            ))}
        </ul>
        <p className="note">
          <Maths text={result.method_note} />
        </p>
        {result.schools.map((s) => (
          <details key={s.id}>
            <summary>Checks for the {s.name} set</summary>
            <ChecksTable checks={s.checks} />
          </details>
        ))}
      </BenchDetails>
    </>
  );
}

function SetsTable({ schools }: { schools: SchoolResult[] }) {
  return (
    <div className="table-scroll">
      <table aria-label="School sets">
        <caption>
          What each set assumes. Policy views are described, not modelled: every set uses the same
          rule (φ_π = 0.5, φ_x = 0).
        </caption>
        <thead>
          <tr>
            <th scope="col">Set</th>
            <th scope="col">a</th>
            <th scope="col">κ</th>
            <th scope="col">Assumes about the economy</th>
            <th scope="col">Policy views (not modelled here)</th>
          </tr>
        </thead>
        <tbody>
          {schools.map((s) => (
            <tr key={s.id} data-testid={`set-${s.id}`}>
              <th scope="row">{s.name}</th>
              <td>{formatSig(s.parameters.a ?? Number.NaN, 6)}</td>
              <td>{formatSig(s.parameters.kappa ?? Number.NaN, 6)}</td>
              <td>
                <ul>
                  {s.assumes.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </td>
              <td>{s.policy_views}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricsTable({ result }: { result: SchoolsResponse }) {
  // 1/κ is proved only when no cost-push acts after the inflation peak (3.4 D5): fail safe for
  // any cost-push preset that lasts beyond lag 0.
  const proved = !(result.preset.startsWith("cost_push.") && !result.preset.endsWith(".one_off"));
  return (
    <div className="table-scroll">
      <table aria-label="Metrics by set">
        <caption>
          Listed in historical order, not ranked. Peak, half-life and cumulative are measured within
          the horizon (lags 0 to {result.horizon - 1}). Any difference comes from a and κ alone.
        </caption>
        <thead>
          <tr>
            <th scope="col">Set</th>
            <th scope="col">x peak (lag)</th>
            <th scope="col">π̃ peak (lag)</th>
            <th scope="col">π̃ half-life (lags, measured)</th>
            <th scope="col">Cumulative x (measured)</th>
            <th scope="col">Sacrifice ratio</th>
          </tr>
        </thead>
        <tbody>
          {result.schools.map((s) => {
            const m = s.summary;
            const sr = m.sacrifice_ratio;
            const kappa = s.parameters.kappa ?? Number.NaN;
            return (
              <tr key={s.id}>
                <th scope="row">{s.name}</th>
                <td>
                  {formatSig(m.output_gap.peak_value, 6)} ({m.output_gap.peak_lag})
                </td>
                <td>
                  {formatSig(m.inflation_gap.peak_value, 6)} ({m.inflation_gap.peak_lag})
                </td>
                <td title={m.inflation_gap.half_life_reason ?? undefined}>
                  {dash(m.inflation_gap.half_life)}
                </td>
                <td>{formatSig(m.output_gap.cumulative, 6)}</td>
                <td data-testid={`sr-${s.id}`}>
                  {sr == null
                    ? `— (${m.sacrifice_ratio_reason ?? "not defined"})`
                    : proved
                      ? `${formatSig(sr, 6)} = 1/κ = ${formatSig(1 / kappa, 6)} (proved)`
                      : `${formatSig(sr, 6)} (measured)`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
