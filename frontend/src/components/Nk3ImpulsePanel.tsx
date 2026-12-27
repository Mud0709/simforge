"use client";

import type { Data } from "plotly.js";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  ApiError,
  getImpulseLibrary,
  type ImpulseLibraryEntry,
  type ImpulseRequest,
  type ImpulseResponse,
  type Nk3Parameters,
  runImpulseResponses,
  type SeriesMetrics,
} from "@/lib/api/client";
import { type NumericFieldSpec, spec, validateField } from "@/lib/fields";
import { NK3_TABS } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { IMPULSE_LESSON } from "@/lib/lessons/labEconomy";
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

/** Inputs a reopened run brings back to the panel (all as typed text, except the preset). */
export interface ImpulseInputs {
  preset: string;
  persistence: string;
  horizon: string;
}

const KIND_LABELS: Record<string, string> = {
  demand: "Demand",
  fiscal: "Fiscal",
  monetary: "Monetary",
  cost_push: "Cost-push",
};
const DEFAULT_PRESET = "demand.one_off";
const COST_PUSH_PERSISTENCE_CAP = 0.9; // 3.3 D3, mirrored from the server
const PERSISTENCE_CAP = 0.95; // 3.4 D2, mirrored from the server

const HORIZON = spec("ImpulseRequest", "horizon", "Horizon", "periods", {
  plain: "How many periods to follow.",
});
// Built by hand: the contract's persistence has no numeric default (null means "the preset's
// own"), and its cap depends on the kind, so spec() cannot describe it. The server decides.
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
  [
    "output_gap",
    "Output gap x",
    "Output gap response x",
    "Output gap (log points, about % if small)",
  ],
  [
    "inflation_gap",
    "Inflation gap π̃",
    "Inflation gap response π̃",
    "Inflation gap (percentage points per period)",
  ],
  [
    "rate_gap",
    "Real-rate gap r̃",
    "Real-rate gap response r̃",
    "Real-rate gap (percentage points per period)",
  ],
  [
    "unemployment_gap",
    "Unemployment gap ũ",
    "Unemployment gap response ũ",
    "Unemployment gap (percentage points)",
  ],
] as const;
type SeriesKey = (typeof SERIES)[number][0];

const BASELINE = "#64748b";
const RESPONSE = "#2563eb";

const dash = (v: number | null | undefined) => (v == null ? "—" : formatSig(v, 6));

/**
 * Impulse responses of the NK model (roadmap 3.4): one library shock of size 1 at period 1,
 * traced for H periods with the parameters typed in the NK form above, and the measured
 * peak, half-life, cumulative response and sacrifice ratio.
 */
export function Nk3ImpulsePanel({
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
  /** A reopened run's preset, persistence and horizon. */
  initial?: ImpulseInputs;
}) {
  const [library, setLibrary] = useState<ImpulseLibraryEntry[]>([]);
  const [preset, setPreset] = useState(initial?.preset ?? "");
  const [persistence, setPersistence] = useState(initial?.persistence || "0.5");
  const [horizon, setHorizon] = useState(initial?.horizon ?? String(HORIZON.default));
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [result, setResult] = useState<ImpulseResponse | null>(null);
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

  const groups = useMemo(() => {
    const byKind = new Map<string, ImpulseLibraryEntry[]>();
    for (const e of library) byKind.set(e.kind, [...(byKind.get(e.kind) ?? []), e]);
    return [...byKind];
  }, [library]);

  const entry = library.find((e) => e.id === preset);
  const cases = useMemo(() => library.map((e) => ({ kind: e.id, label: e.name })), [library]);
  const persistent = entry?.profile === "persistent";
  const pField = persistenceField(entry?.kind ?? "");
  const pError = persistent ? validateField(pField, persistence) : null;
  const hError = validateField(HORIZON, horizon);
  const paramsOk = Object.values(parameters).every((v) => Number.isFinite(v));
  const body: ImpulseRequest | null = entry
    ? {
        parameters,
        preset: entry.id,
        persistence: persistent ? Number(persistence) : null,
        horizon: Number(horizon),
      }
    : null;
  // A shown result can outlive its inputs (the form's parameters included): say so, never hide it.
  const bodyKey = JSON.stringify(body);
  const [error, setError] = useRefusal(bodyKey);
  // The settings the page opened on. The form can be edited before the library arrives, and the
  // starting run belongs to these, not to the edits.
  const [openingKey] = useState(() =>
    JSON.stringify({
      parameters,
      preset: DEFAULT_PRESET,
      persistence: null,
      horizon: Number(horizon),
    }),
  );
  useStartingRun(
    "economy.nk3.impulse_responses",
    openingKey,
    setResult,
    setResultKey,
    body !== null,
  );
  const stale = result !== null && resultKey !== bodyKey;

  const lesson = useLesson({
    plan: IMPULSE_LESSON,
    defaults: {
      preset: DEFAULT_PRESET,
      persistence: "0.5",
      horizon: String(HORIZON.default),
      ...economy.defaults,
    },
    values: { preset, persistence, horizon, ...economy.values },
    fill: (v) => {
      setPreset(v.preset ?? DEFAULT_PRESET);
      setPersistence(v.persistence ?? "0.5");
      setHorizon(v.horizon ?? String(HORIZON.default));
      economy.fill(v);
    },
    result,
    stale,
  });

  async function run() {
    setTouched(true);
    if (!body || pError || hError) return;
    if (!paramsOk) {
      setError("Fix the economy and policy rule settings first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      setResult(await runImpulseResponses({ ...body, ...lesson.unsaved }));
      setResultKey(bodyKey);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section aria-label="Impulse responses">
      <Bench
        tryThis={TRY_THIS.impulse}
        run={result}
        lesson={lesson}
        cases={cases}
        stale={stale}
        empty="Pick a shock and run it. The gaps appear here, period by period."
        action={
          <button type="button" onClick={run} disabled={running || !entry}>
            {running ? "Running…" : "Run impulse responses"}
          </button>
        }
        error={error ?? libraryError}
        controls={
          <>
            <Setting name="preset" plain="What hits the economy, in period 0.">
              <label htmlFor="irf-preset">Shock preset</label>
              <select
                id="irf-preset"
                value={preset}
                title={entry?.description}
                onChange={(e) => setPreset(e.target.value)}
              >
                {groups.map(([kind, entries]) => (
                  <optgroup key={kind} label={KIND_LABELS[kind] ?? kind}>
                    {entries.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Setting>
            {entry && <p className="note">{entry.description}</p>}
            {entry?.kind === "fiscal" && (
              <p className="note">
                A fiscal shock works through the same channel as demand in this model: both shift
                d_t in the IS curve one for one, so their responses are identical.
              </p>
            )}
            {persistent && (
              <NumberField
                field={pField}
                value={persistence}
                error={touched ? pError : null}
                onChange={setPersistence}
                idPrefix="irf-"
              />
            )}
            <NumberField
              field={HORIZON}
              value={horizon}
              error={touched ? hError : null}
              onChange={setHorizon}
              idPrefix="irf-"
            />
            {settings}
          </>
        }
      >
        {result && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="irf-stale">
                These results are for earlier inputs. Run again to update them.
              </p>
            )}
            <ImpulseResults result={result} />
          </div>
        )}
      </Bench>
    </section>
  );
}

function ImpulseResults({ result }: { result: ImpulseResponse }) {
  const charts = useMemo(
    () =>
      SERIES.map(([key, , title, unit]) => {
        const data: Data[] = [
          {
            x: result.lags,
            y: result.lags.map(() => 0),
            name: "Without the shock",
            mode: "lines",
            line: { color: BASELINE, width: 1, dash: "dot" },
          },
          {
            x: result.lags,
            y: result[key],
            name: "With the shock",
            mode: "lines+markers",
            line: { color: RESPONSE, width: 2 },
          },
        ];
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
  const s = result.summary;
  const metrics = (key: SeriesKey): SeriesMetrics => s[key];

  return (
    <>
      <GraphTabs>{charts}</GraphTabs>
      <IllustrativeNote
        note={`${result.illustrative_note} The shock has size 1 and the model is linear, so a shock of size A gives A times these responses.`}
      />
      <BenchDetails checks={result.checks}>
        <div className="table-scroll">
          <table aria-label="Impulse response metrics">
            <caption>
              Peak, half-life and cumulative are measured within the horizon (lags 0 to{" "}
              {result.horizon - 1}); long-run is the steady state the series settles at.
            </caption>
            <thead>
              <tr>
                <th scope="col">Series</th>
                <th scope="col">Peak lag</th>
                <th scope="col">Peak value</th>
                <th scope="col">Half-life (lags)</th>
                <th scope="col">Cumulative</th>
                <th scope="col">Long-run</th>
                <th scope="col">Why no half-life</th>
              </tr>
            </thead>
            <tbody>
              {SERIES.map(([key, label]) => {
                const m = metrics(key);
                const td = (field: string, text: string) => (
                  <td data-testid={`metric-${key}-${field}`}>{text}</td>
                );
                return (
                  <tr key={key}>
                    <th scope="row">
                      <Maths text={label} />
                    </th>
                    {td("peak_lag", formatSig(m.peak_lag, 6))}
                    {td("peak_value", formatSig(m.peak_value, 6))}
                    {td("half_life", dash(m.half_life))}
                    {td("cumulative", formatSig(m.cumulative, 6))}
                    {td("steady_state", formatSig(m.steady_state, 6))}
                    <td>{m.half_life_reason ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p>
          Asymptotic half-life (from the slowest decay rate, a formula, not measured):{" "}
          <span data-testid="asymptotic-half-life">{dash(s.asymptotic_half_life)}</span> lags
        </p>
        <SacrificeRatio result={result} />
        <p className="note">
          <Maths text={result.sacrifice_ratio_note} />
        </p>
        <CsvDownloads response={result} />
        <h3>Equations</h3>
        <EquationsList equations={result.equations} />
        <h3>Checks for this run</h3>
        <ChecksTable checks={result.checks} />
      </BenchDetails>
    </>
  );
}

function SacrificeRatio({ result }: { result: ImpulseResponse }) {
  const s = result.summary;
  const value = <span data-testid="sacrifice-ratio-value">{dash(s.sacrifice_ratio)}</span>;
  if (s.sacrifice_ratio == null) {
    return (
      <p data-testid="sacrifice-ratio">
        Sacrifice ratio: {value}. Not defined for this run: {s.sacrifice_ratio_reason}
      </p>
    );
  }
  const window = `lags ${s.sacrifice_ratio_peak_lag} to ${s.sacrifice_ratio_trough_lag}`;
  if (result.preset === "cost_push.persistent") {
    return (
      <p data-testid="sacrifice-ratio">
        Sacrifice ratio ({window}): {value}. Measured: the lasting cost-push term changes the
        Phillips-curve sum, so no closed form is claimed here.
      </p>
    );
  }
  return (
    <p data-testid="sacrifice-ratio">
      Sacrifice ratio ({window}): {value}. It equals <Maths text={"1/κ"} /> ={" "}
      {formatSig(1 / (result.parameters.kappa ?? Number.NaN), 6)}, proved for this preset.
    </p>
  );
}
