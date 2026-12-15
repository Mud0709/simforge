"use client";

import type { Data } from "plotly.js";
import { useEffect, useMemo, useState } from "react";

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
import { formatSig } from "@/lib/format";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { NumberField } from "./NumberField";
import { PlotlyChart } from "./PlotlyChart";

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

const HORIZON = spec("ImpulseRequest", "horizon", "IRF horizon", "periods");
// Built by hand: the contract's persistence has no numeric default (null means "the preset's
// own"), and its cap depends on the kind, so spec() cannot describe it. The server decides.
const persistenceField = (kind: string): NumericFieldSpec => ({
  name: "persistence",
  label: "Persistence ρ",
  unit: "",
  description: "How much of the shock is left the next period (0 to the cap).",
  default: 0.5,
  min: 0,
  max: kind === "cost_push" ? COST_PUSH_PERSISTENCE_CAP : PERSISTENCE_CAP,
});

const SERIES = [
  ["output_gap", "Output gap x", "x", "Output gap response x", "x (log points from potential)"],
  [
    "inflation_gap",
    "Inflation gap π̃",
    "π̃",
    "Inflation gap response π̃",
    "π̃ (percentage points per period)",
  ],
  [
    "rate_gap",
    "Real-rate gap r̃",
    "r̃",
    "Real-rate gap response r̃",
    "r̃ (percentage points per period)",
  ],
  [
    "unemployment_gap",
    "Unemployment gap ũ",
    "ũ",
    "Unemployment gap response ũ",
    "ũ (percentage points)",
  ],
] as const;
type SeriesKey = (typeof SERIES)[number][0];

const BASELINE = "var(--series-muted)";
const RESPONSE = "var(--series-1)";

const dash = (v: number | null | undefined) => (v == null ? "—" : formatSig(v, 6));

/**
 * Impulse responses of the NK model (roadmap 3.4): one library shock of size 1 at period 1,
 * traced for H periods with the parameters typed in the NK form above, and the measured
 * peak, half-life, cumulative response and sacrifice ratio.
 */
export function Nk3ImpulsePanel({
  parameters,
  initial,
}: {
  parameters: Nk3Parameters;
  /** A reopened run's preset, persistence and horizon. */
  initial?: ImpulseInputs;
}) {
  const [library, setLibrary] = useState<ImpulseLibraryEntry[]>([]);
  const [preset, setPreset] = useState(initial?.preset ?? "");
  const [persistence, setPersistence] = useState(initial?.persistence || "0.5");
  const [horizon, setHorizon] = useState(initial?.horizon ?? String(HORIZON.default));
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        if (current) setError(err instanceof ApiError ? err.message : "Unexpected error");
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
  const stale = result !== null && resultKey !== JSON.stringify(body);

  async function run() {
    setTouched(true);
    if (!body || pError || hError) return;
    if (!paramsOk) {
      setError("Fix the model parameters in the form above first.");
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const key = JSON.stringify(body);
      setResult(await runImpulseResponses(body));
      setResultKey(key);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="card" aria-labelledby="irf-heading">
      <h2 id="irf-heading">Impulse responses</h2>
      <p className="note">
        Pick one shock from the library. It has size 1 and starts at period 1, with every other
        shock switched off and the parameters of the form above. The charts show how far each gap
        moves at each lag after the shock starts.
      </p>
      <div className="field">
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
      </div>
      {entry && <p className="note">{entry.description}</p>}
      {entry?.kind === "fiscal" && (
        <p className="note">
          A fiscal shock works through the same channel as demand in this model: both shift d_t in
          the IS curve one for one, so their responses are identical.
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
      <button type="button" onClick={run} disabled={running || !entry}>
        {running ? "Running…" : "Run impulse responses"}
      </button>
      {error && (
        <p className="api-error" role="alert">
          {error}
        </p>
      )}
      {stale && (
        <p className="note" role="status" data-testid="irf-stale">
          These results are for earlier inputs. Run again to update them.
        </p>
      )}
      {result && <ImpulseResults result={result} />}
    </section>
  );
}

function ImpulseResults({ result }: { result: ImpulseResponse }) {
  const charts = useMemo(
    () =>
      SERIES.map(([key, , trace, title, unit]) => {
        const data: Data[] = [
          {
            x: result.lags,
            y: result.lags.map(() => 0),
            name: "baseline (no shock)",
            mode: "lines",
            line: { color: BASELINE, width: 1, dash: "dot" },
          },
          {
            x: result.lags,
            y: result[key],
            name: trace,
            mode: "lines+markers",
            line: { color: RESPONSE, width: 2 },
          },
        ];
        return (
          <PlotlyChart
            key={key}
            title={title}
            data={data}
            height={300}
            layout={{
              xaxis: { title: { text: "Lag (periods after the shock starts)" } },
              yaxis: { title: { text: unit } },
            }}
          />
        );
      }),
    [result],
  );
  const s = result.summary;
  const metrics = (key: SeriesKey): SeriesMetrics => s[key];

  return (
    <>
      <IllustrativeNote
        note={`${result.illustrative_note} The shock has size 1 and the model is linear, so a shock of size A gives A times these responses.`}
      />
      <div className="chart-grid">{charts}</div>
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
                  <th scope="row">{label}</th>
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
      <p className="note">{result.sacrifice_ratio_note}</p>
      <h3>Equations</h3>
      <EquationsList equations={result.equations} />
      <h3>Checks for this run</h3>
      <ChecksTable checks={result.checks} />
      <CsvDownloads response={result} />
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
      Sacrifice ratio ({window}): {value}. It equals 1/κ ={" "}
      {formatSig(1 / (result.parameters.kappa ?? Number.NaN), 6)}, proved for this preset.
    </p>
  );
}
