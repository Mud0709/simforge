"use client";

import { RESONANCE_LESSON } from "@/lib/lessons/labPhysics";
import { pick } from "@/lib/lessons/rows";
import { useLesson } from "./Lesson";
import type { Data } from "plotly.js";
import { type FormEvent, useMemo, useState } from "react";

import {
  ApiError,
  type LoggedRun,
  type ResonanceSweepParameters,
  type ResonanceSweepResponse,
  type SolverSettings,
  runResonanceSweep,
} from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { RESONANCE_SWEEP_FIELDS, RESONANCE_SWEEP_METHODS } from "@/lib/oscillator/fields";
import { AssumptionsList } from "./AssumptionsList";
import { Bench, BenchDetails } from "./Bench";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Maths } from "./Maths";
import { NumberField } from "./NumberField";
import { PlotlyChart } from "./PlotlyChart";
import { ReopenedNote } from "./ReopenedNote";
import { Reproducibility } from "./Reproducibility";
import { useReopenedRun } from "./useReopenedRun";
import { MoreSettings } from "./Workspace";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

/** The inputs a saved sweep stores (`inputs=` in backend/.../routes/oscillator.py). */
export interface StoredSweepInputs {
  parameters: ResonanceSweepParameters;
  solver: SolverSettings;
  n_frequencies: number;
}

const NUMERICAL = "#ea580c";
const EXACT = "#2563eb";
const ID_PREFIX = "sweep-";

/** A number with its unit, or "none" and the reason it does not exist (null is never 0). */
const exactValue = (x: number | null, unit: string) =>
  x === null ? "none: no peak when ζ ≥ 1/√2" : `${formatSig(x, 6)} ${unit}`;

/** The text each field starts with: the contract's defaults, then a reopened run's inputs. */
function initialValues(stored?: StoredSweepInputs): Record<string, string> {
  const given: Record<string, number | undefined> = {
    ...stored?.parameters,
    n_frequencies: stored?.n_frequencies,
    rtol: stored?.solver.rtol,
    atol: stored?.solver.atol,
  };
  return Object.fromEntries(
    RESONANCE_SWEEP_FIELDS.map((f) => [f.name, String(given[f.name] ?? f.default)]),
  );
}

const MODELS = ["physics.oscillator.resonance_sweep"] as const;

/** The simulated resonance curve's page (roadmap 2.5); a saved sweep fills its settings. */
export function ResonanceLab() {
  const [run, setRun] = useState<LoggedRun | null>(null);
  const reopened = useReopenedRun(MODELS, (r) => setRun(r));
  return (
    <>
      <ReopenedNote reopened={reopened} testId="resonance-reopened" />
      <ResonanceSweepPanel
        key={run?.run_id ?? "new"}
        reopened={run ? (run.inputs as unknown as StoredSweepInputs) : undefined}
      />
    </>
  );
}

/**
 * The lock-in amplitude of a driven, damped oscillator at each drive frequency, against the
 * exact formula. `reopened` fills the settings from a saved run.
 */
export function ResonanceSweepPanel({ reopened }: { reopened?: StoredSweepInputs }) {
  const [values, setValues] = useState(() => initialValues(reopened));
  const [method, setMethod] = useState<SolverSettings["method"]>(
    reopened?.solver.method ?? "DOP853",
  );
  const [touched, setTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [sweep, setSweep] = useState<ResonanceSweepResponse | null>(null);
  // The inputs the shown sweep was computed from: a shown result can outlive its inputs, so
  // say so rather than let it pass for the current settings.
  const [sweptKey, setSweptKey] = useState<string | null>(null);
  const inputsKey = JSON.stringify({ values, method });
  const [error, setError] = useRefusal(inputsKey);
  useStartingRun("physics.oscillator.resonance_sweep", inputsKey, setSweep, setSweptKey);
  const stale = sweep !== null && sweptKey !== inputsKey;

  const errors = Object.fromEntries(
    RESONANCE_SWEEP_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );

  const lesson = useLesson({
    plan: RESONANCE_LESSON,
    defaults: { ...initialValues(), method: "DOP853" },
    values: { ...values, method: String(method) },
    fill: (v) => {
      setValues((prev) => pick(v, prev));
      setMethod(v.method as SolverSettings["method"]);
    },
    result: sweep,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some((m) => m !== null)) return;
    const num = (name: string) => Number(values[name]);
    setRunning(true);
    setError(null);
    try {
      const key = inputsKey;
      setSweep(
        await runResonanceSweep({
          parameters: {
            mass: num("mass"),
            spring_constant: num("spring_constant"),
            damping_coefficient: num("damping_coefficient"),
            drive_amplitude: num("drive_amplitude"),
            omega_min: num("omega_min"),
            omega_max: num("omega_max"),
            settle_tolerance: num("settle_tolerance"),
          },
          solver: { method, rtol: num("rtol"), atol: num("atol") },
          n_frequencies: num("n_frequencies"),
          ...lesson.unsaved,
        }),
      );
      setSweptKey(key);
    } catch (err) {
      // The server checks the combined rules (range, damping, budget) and says why it refused.
      setError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setRunning(false);
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      field={f}
      idPrefix={ID_PREFIX}
      value={values[f.name] ?? ""}
      error={touched ? (errors[f.name] ?? null) : null}
      onChange={(v) => setValues((prev) => ({ ...prev, [f.name]: v }))}
    />
  );

  const data = useMemo<Data[]>(() => {
    if (!sweep) return [];
    const { peak: p, resonance: curve } = sweep;
    return [
      {
        x: curve.angular_frequency,
        y: curve.amplitude,
        name: "From the formula",
        mode: "lines",
        line: { color: EXACT, width: 2, dash: "dash" },
      },
      {
        x: sweep.angular_frequencies,
        y: sweep.amplitudes,
        name: "Simulated",
        mode: "markers",
        marker: { color: NUMERICAL, size: 7 },
      },
      {
        x: [p.angular_frequency],
        y: [p.amplitude],
        name: "Biggest swing",
        mode: "markers",
        marker: { color: "#dc2626", size: 11 },
      },
    ];
  }, [sweep]);

  const rows = sweep && [
    [
      "Refined peak frequency (numerical)",
      "peak-frequency",
      sweep.peak.uncertainty === null
        ? `${formatSig(sweep.peak.angular_frequency, 6)} rad/s`
        : `${formatSig(sweep.peak.angular_frequency, 6)} ± ${formatSig(sweep.peak.uncertainty, 1)} rad/s (estimate)`,
    ],
    [
      "Refined peak amplitude (numerical)",
      "peak-amplitude",
      `${formatSig(sweep.peak.amplitude, 6)} m`,
    ],
    [
      "Exact peak frequency ω_r (formula)",
      "exact-peak-frequency",
      exactValue(sweep.peak.exact_angular_frequency, "rad/s"),
    ],
    [
      "Exact peak amplitude A_max (formula)",
      "exact-peak-amplitude",
      exactValue(sweep.peak.exact_amplitude, "m"),
    ],
    [
      "Grid step ÷ damping rate γ (formula)",
      "grid-step-over-gamma",
      formatSig(sweep.grid_step_over_gamma, 6),
    ],
    [
      "Solver work, right-hand-side evaluations (numerical)",
      "n-rhs-evaluations",
      String(sweep.n_rhs_evaluations),
    ],
  ];

  return (
    <section aria-label="Simulated resonance curve">
      <Bench
        lesson={lesson}
        tryThis={TRY_THIS.resonance}
        run={sweep}
        stale={stale}
        empty="Run the sweep. The size of the swings at each push rate appears here."
        action={
          <button type="submit" form="resonance-form" disabled={running}>
            {running ? "Sweeping…" : "Sweep drive frequency"}
          </button>
        }
        error={error}
        controls={
          <form
            id="resonance-form"
            onSubmit={onSubmit}
            noValidate
            aria-label="Resonance sweep inputs"
          >
            <fieldset>
              <legend>Oscillator and drive</legend>
              {RESONANCE_SWEEP_FIELDS.slice(0, 4).map(field)}
            </fieldset>
            <fieldset>
              <legend>Frequencies and settling</legend>
              {RESONANCE_SWEEP_FIELDS.slice(4, 8).map(field)}
            </fieldset>
            <MoreSettings
              title="Solver settings"
              invalid={touched && RESONANCE_SWEEP_FIELDS.slice(8).some((f) => errors[f.name])}
            >
              <fieldset>
                <legend>Numerical solver</legend>
                <div className="field">
                  <label htmlFor="sweep-method">Method</label>
                  <select
                    id="sweep-method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as SolverSettings["method"])}
                  >
                    {RESONANCE_SWEEP_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                {RESONANCE_SWEEP_FIELDS.slice(8).map(field)}
              </fieldset>
            </MoreSettings>
          </form>
        }
      >
        {sweep && rows && (
          <div className={stale ? "stale" : undefined}>
            {stale && (
              <p className="note" role="status" data-testid="sweep-stale">
                This sweep is for earlier inputs. Sweep again to update it.
              </p>
            )}
            <PlotlyChart
              title="Simulated resonance curve: amplitude against drive frequency"
              data={data}
              layout={{
                xaxis: { title: { text: "Drive angular frequency ω (rad/s)" } },
                yaxis: { title: { text: "Amplitude A (m)" }, rangemode: "tozero" },
              }}
            />
            <BenchDetails checks={sweep.checks}>
              <dl className="stats">
                {rows.map(([label, id, text]) => (
                  <div key={id}>
                    <dt>
                      <Maths text={label ?? ""} />
                    </dt>
                    <dd data-testid={id}>{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="note">
                The dots are simulated in small steps ({sweep.solver.method}). The dashed line is
                the exact formula. <Maths text={sweep.peak.uncertainty_note} />
              </p>
              <CsvDownloads response={sweep} />
              <ChecksTable checks={sweep.checks} />
              <AssumptionsList assumptions={sweep.assumptions} />
              <Reproducibility metadata={sweep.metadata} />
            </BenchDetails>
          </div>
        )}
      </Bench>
    </section>
  );
}
