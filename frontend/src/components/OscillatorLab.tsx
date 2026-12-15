"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";

import {
  AbortedError,
  ApiError,
  type LoggedRun,
  type OscillatorRequest,
  type OscillatorResponse,
  type SolverSettings,
  simulateOscillator,
} from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  OSCILLATOR_PARAMETER_FIELDS,
  PRESETS,
  toOscillatorParameters,
} from "@/lib/oscillator/fields";
import { SOLVER_FIELDS, SOLVER_METHODS } from "@/lib/projectile/fields";
import { LiveNumber, type LiveRange } from "./LiveNumber";
import { NumberField } from "./NumberField";
import { OscillatorScene } from "./animation/OscillatorScene";
import {
  OscillatorAssumptions,
  OscillatorCharts,
  OscillatorSummary,
  OscillatorValidation,
  OscillatorWorking,
  oscillatorSentence,
} from "./OscillatorResults";
import { ReferenceRunPanel } from "./ReferenceRunPanel";
import { ResonanceSweepPanel, type StoredSweepInputs } from "./ResonanceSweepPanel";
import { OscillatorPlayground } from "./OscillatorPlayground";
import { TextbookPage } from "./TextbookPage";
import { STALE_INPUTS_NOTE } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";

type FormValues = Record<string, string>;
type Method = SolverSettings["method"];

const ALL_FIELDS: readonly NumericFieldSpec[] = [...OSCILLATOR_PARAMETER_FIELDS, ...SOLVER_FIELDS];
const FIELD = Object.fromEntries(ALL_FIELDS.map((f) => [f.name, f])) as Record<
  string,
  NumericFieldSpec
>;
const INITIAL_VALUES: FormValues = Object.fromEntries(
  ALL_FIELDS.map((f) => [f.name, String(f.default)]),
);
const DEFAULT_METHOD: Method = "DOP853";
// A preset sets every physical field: the contract's defaults, then its own changes.
const PHYSICAL_DEFAULTS = Object.fromEntries(
  OSCILLATOR_PARAMETER_FIELDS.map((f) => [f.name, String(f.default)]),
);
const PAGE_MODELS = ["physics.oscillator"] as const;
// A saved sweep reopens into its own panel, not into the simulation form.
const SWEEP_MODEL = "physics.oscillator.resonance_sweep";

/**
 * How each live number moves when dragged or stepped (typing accepts the whole contract
 * range). Mass and stiffness span decades, so they move on a log scale.
 */
const LIVE: Record<string, { range: LiveRange; words: string }> = {
  mass: { range: { scale: "log", min: 0.1, max: 10, stepsPerDecade: 20 }, words: "kilograms" },
  spring_constant: {
    range: { scale: "log", min: 1, max: 1000, stepsPerDecade: 20 },
    words: "newtons per metre",
  },
  initial_displacement: {
    range: { scale: "linear", min: -0.5, max: 0.5, step: 0.01 },
    words: "metres",
  },
  damping_coefficient: {
    range: { scale: "linear", min: 0, max: 20, step: 0.1 },
    words: "kilograms per second",
  },
  drive_amplitude: { range: { scale: "linear", min: 0, max: 10, step: 0.1 }, words: "newtons" },
  drive_angular_frequency: {
    range: { scale: "linear", min: 0, max: 30, step: 0.1 },
    words: "radians per second",
  },
};

const PRESET_LINKS: { name: keyof typeof PRESETS; text: string }[] = [
  { name: "Simple", text: "with no drag" },
  { name: "Damped", text: "with light drag" },
  { name: "Driven", text: "driven at its natural frequency" },
];

function toRequest(values: FormValues, method: Method): OscillatorRequest {
  return {
    parameters: toOscillatorParameters(values),
    solver: { method, rtol: Number(values.rtol), atol: Number(values.atol) },
  };
}

export function OscillatorLab() {
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [method, setMethod] = useState<Method>(DEFAULT_METHOD);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running" | "saving">("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<OscillatorResponse | null>(null);
  // The request behind the result on screen: "Keep this run" resends exactly this.
  const [shownRequest, setShownRequest] = useState<OscillatorRequest | null>(null);
  // The result is current only while the inputs still match the ones it came from.
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [solverOpen, setSolverOpen] = useState(false);
  const currentKey = JSON.stringify([values, method]);
  const referenceRun = useReferenceRun();
  const [reopenedSweep, setReopenedSweep] = useState<LoggedRun | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  // The request behind the result on screen, and whether a save is in flight, for code that
  // finishes after newer state (a save must not land on a newer run's result).
  const shownRef = useRef<OscillatorRequest | null>(null);
  const saving = useRef(false);
  // The latest inputs, for a live number's commit that fires after another number changed.
  const valuesRef = useRef(values);
  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const errors = Object.fromEntries(
    ALL_FIELDS.map((f) => [f.name, validateField(f, values[f.name] ?? "")]),
  );
  const hasErrors = Object.values(errors).some((e) => e !== null);

  /** Run unsaved; a newer run cancels an older one still in flight. */
  async function run(vals: FormValues, meth: Method) {
    const bad = ALL_FIELDS.some((f) => validateField(f, vals[f.name] ?? "") !== null);
    if (bad) {
      setTouched(true);
      return;
    }
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const body = toRequest(vals, meth);
    setStatus("running");
    setApiError(null);
    try {
      const response = await simulateOscillator(
        { ...body, save_experiment: false },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResult(response);
      setShownRequest(body);
      shownRef.current = body;
      setResultKey(JSON.stringify([vals, meth]));
    } catch (err) {
      if (err instanceof AbortedError || controller.signal.aborted) return;
      // The server checks the combined rules (drive frequency, tolerances) and says why it
      // refused; its message is shown as it is.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setStatus(saving.current ? "saving" : "idle");
      }
    }
  }

  const reopened = useReopenedRun(
    [...PAGE_MODELS, SWEEP_MODEL],
    (run_) => {
      if (run_.model_id === SWEEP_MODEL) {
        // The sweep opens in its own panel; the simulation above shows the default set-up.
        setReopenedSweep(run_);
        void run(INITIAL_VALUES, DEFAULT_METHOD);
        return;
      }
      const inputs = run_.inputs as {
        parameters: Record<string, number>;
        solver: { method: Method; rtol: number; atol: number };
      };
      const stored: Record<string, number | undefined> = {
        ...inputs.parameters,
        rtol: inputs.solver.rtol,
        atol: inputs.solver.atol,
      };
      const next = Object.fromEntries(
        Object.entries(INITIAL_VALUES).map(([k, v]) => [
          k,
          stored[k] === undefined ? v : String(stored[k]),
        ]),
      );
      setValues(next);
      setMethod(inputs.solver.method);
      // Non-default solver settings are shown, not hidden in a closed box.
      if (
        inputs.solver.method !== DEFAULT_METHOD ||
        String(inputs.solver.rtol) !== INITIAL_VALUES.rtol ||
        String(inputs.solver.atol) !== INITIAL_VALUES.atol
      )
        setSolverOpen(true);
      void run(next, inputs.solver.method);
    },
    [],
    true,
    PAGE_MODELS,
  );

  // A ?run= link that fails (missing, or another model's run) still shows the default set-up.
  const reopenFailed = reopened.error !== null;
  useEffect(() => {
    if (!reopenFailed) return;
    const start = setTimeout(() => void run(INITIAL_VALUES, DEFAULT_METHOD), 0);
    return () => clearTimeout(start);
    // Once, when the reopen fails.
  }, [reopenFailed]);

  // On load, show the default set-up straight away, unless a saved run is being reopened (then
  // the reopened run's own inputs are run once they arrive, and the defaults never are).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Started from a timer, not the effect body, so the first state change comes after mount.
    const start = params.get("run")
      ? null
      : setTimeout(() => void run(INITIAL_VALUES, DEFAULT_METHOD), 0);
    const pending = inFlight;
    return () => {
      if (start) clearTimeout(start);
      pending.current?.abort();
    };
    // Runs once, when the page opens.
  }, []);

  async function keep() {
    const body = shownRequest;
    if (!body || saving.current) return;
    saving.current = true;
    setStatus("saving");
    setApiError(null);
    try {
      const saved = await simulateOscillator({ ...body, save_experiment: true });
      // A newer run may have replaced the result meanwhile; the saved one is then not shown
      // (it is in the experiment log all the same).
      if (shownRef.current === body) setResult(saved);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      saving.current = false;
      setStatus(inFlight.current ? "running" : "idle");
    }
  }

  const set = (name: string, v: string) => setValues((prev) => ({ ...prev, [name]: v }));
  const commit = (name: string) => (v: string) =>
    void run({ ...valuesRef.current, [name]: v }, method);

  const live = (name: string) => (
    <LiveNumber
      field={FIELD[name]!}
      value={values[name] ?? ""}
      range={LIVE[name]!.range}
      unitWords={LIVE[name]!.words}
      onChange={(v) => set(name, v)}
      onCommit={commit(name)}
    />
  );

  function applyPreset(name: keyof typeof PRESETS) {
    const next = { ...values, ...PHYSICAL_DEFAULTS, ...PRESETS[name] };
    setValues(next);
    void run(next, method);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    void run(values, method);
  }

  const stale = result !== null && resultKey !== currentKey;
  const saved = result?.metadata.experiment_saved ?? false;
  const driven = Number(values.drive_amplitude) > 0;

  // The full id is for screen readers and tests ("Showing run …"); the eye gets a short form.
  const statusLine =
    status === "running" ? (
      "Updating…"
    ) : status === "saving" ? (
      "Saving…"
    ) : result ? (
      <>
        <span className="sr-only">
          Showing run {result.metadata.run_id}
          {saved ? ", saved." : ", not saved yet."}
        </span>
        <span aria-hidden="true">{saved ? "Saved to your experiment log." : "Not saved yet."}</span>
      </>
    ) : (
      ""
    );

  const lede = (
    <>
      <p>
        Hang a {live("mass")} mass on a spring of stiffness {live("spring_constant")}. Pull it{" "}
        {live("initial_displacement")} from where it rests and let go. Air and friction slow it with
        a drag force proportional to its speed, with coefficient {live("damping_coefficient")}.
      </p>
      <p>
        Now push it back and forth with a force of {live("drive_amplitude")} at{" "}
        {live("drive_angular_frequency")}
        {driven ? "." : " (a force of 0 N means no push)."}
      </p>
      <p className="tb-hint">
        Drag a blue number sideways, or tab to it and use the arrow keys; press Enter or tap it to
        type an exact value. The figures update when you let go. Try it{" "}
        {PRESET_LINKS.map((p, i) => (
          <span key={p.name}>
            {i > 0 && (i === PRESET_LINKS.length - 1 ? ", or " : ", ")}
            <button type="button" className="link-button" onClick={() => applyPreset(p.name)}>
              {p.text}
            </button>
          </span>
        ))}
        .
      </p>
    </>
  );

  return (
    <>
      <OscillatorPlayground
        mass={Number(values.mass)}
        stiffness={Number(values.spring_constant)}
        damping={Number(values.damping_coefficient)}
        check={
          result && !stale
            ? {
                displacement: result.diagnostics.max_displacement_error,
                energy: result.diagnostics.max_energy_balance_residual,
              }
            : null
        }
        onKnob={(name, v) => {
          const next = { ...valuesRef.current, [name]: String(v) };
          setValues(next);
          void run(next, method);
        }}
        onSet={(set) => {
          const next = {
            ...valuesRef.current,
            ...PHYSICAL_DEFAULTS,
            drive_amplitude: "0",
            initial_displacement: "0.1",
            initial_velocity: "0",
            mass: String(set.mass),
            spring_constant: String(set.spring_constant),
            damping_coefficient: String(set.damping_coefficient),
          };
          setValues(next);
          void run(next, method);
        }}
      />
      <h2 className="pg-labhead">The full lab</h2>
      <TextbookPage
        lede={lede}
        margin={result && !stale && <OscillatorWorking result={result} />}
        status={
          <>
            {statusLine}{" "}
            {result && !saved && (
              <button
                type="button"
                onClick={() => void keep()}
                disabled={status !== "idle" || stale}
              >
                Keep this run
              </button>
            )}
            {saved && <Link href="/experiments">See it in the experiment log</Link>}
          </>
        }
      >
        {reopened.note && <p className="note">{reopened.note}</p>}
        {reopened.error && (
          <p className="api-error" role="alert">
            {reopened.error}
          </p>
        )}
        {apiError && (
          <p className="api-error" role="alert">
            {apiError}
          </p>
        )}

        <section aria-label="Visualisation" className="tb-section">
          {stale && <p className="api-error stale">{STALE_INPUTS_NOTE}</p>}
          {result ? (
            <>
              <p className="tb-sentence" data-testid="result-sentence">
                {oscillatorSentence(result)}
              </p>
              <OscillatorCharts result={result} reference={referenceRun.response} />
              {(result.parameters.drive_amplitude ?? 0) > 0 && !result.resonance && (
                <p className="note">
                  No resonance curve: without damping the steady swing at resonance has no finite
                  size. Give the drag coefficient a value above zero to see one.
                </p>
              )}
              <h2>Watch it move</h2>
              <OscillatorScene
                key={result.metadata.run_id}
                t={result.series.t}
                x={result.series.x}
                xExact={result.series.x_exact}
                cycles={result.diagnostics.cycles}
              />
            </>
          ) : (
            <p className="empty">The figures appear here once the first run is back.</p>
          )}
        </section>

        <section aria-labelledby="tb-check" className="tb-section">
          <h2 id="tb-check">Is the computer right?</h2>
          <p>
            Every run is solved numerically and compared with the exact solution and with the energy
            balance. Change the solver or its tolerances, or type every input as a number, here. To
            see how different solvers drift over long runs,{" "}
            <Link href="/physics/oscillator/integrators">
              compare integrators on the oscillator
            </Link>
            .
          </p>
          <details
            className="tb-details"
            open={solverOpen || (touched && hasErrors) || undefined}
            onToggle={(e) => setSolverOpen((e.target as HTMLDetailsElement).open)}
          >
            <summary>Every input as a number, and the solver</summary>
            <form onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
              <fieldset>
                <legend>Physical parameters</legend>
                {OSCILLATOR_PARAMETER_FIELDS.map((f) => (
                  <NumberField
                    key={f.name}
                    field={f}
                    value={values[f.name] ?? ""}
                    error={touched ? (errors[f.name] ?? null) : null}
                    onChange={(v) => set(f.name, v)}
                  />
                ))}
              </fieldset>
              <fieldset>
                <legend>Numerical solver</legend>
                <div className="field">
                  <label htmlFor="field-method">Method</label>
                  <select
                    id="field-method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as Method)}
                  >
                    {SOLVER_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                {SOLVER_FIELDS.map((f) => (
                  <NumberField
                    key={f.name}
                    field={f}
                    value={values[f.name] ?? ""}
                    error={touched ? (errors[f.name] ?? null) : null}
                    onChange={(v) => set(f.name, v)}
                  />
                ))}
              </fieldset>
              <button type="submit" disabled={status === "running"}>
                Run with these numbers
              </button>
            </form>
          </details>
          <section aria-label="Validation">
            {result ? <OscillatorValidation result={result} /> : null}
          </section>
          <section aria-label="Results">
            <h3>Every number from this run</h3>
            {result ? <OscillatorSummary result={result} /> : null}
          </section>
        </section>

        <section aria-labelledby="tb-compare" className="tb-section">
          <h2 id="tb-compare">Comparing two runs</h2>
          {result || referenceRun.reference ? (
            <ReferenceRunPanel run={referenceRun} current={result} modelIds={PAGE_MODELS} />
          ) : null}
        </section>

        <section aria-labelledby="tb-assume" className="tb-section">
          <h2 id="tb-assume">What the model leaves out</h2>
          <section aria-label="Assumptions">
            {result ? <OscillatorAssumptions result={result} /> : null}
          </section>
        </section>
      </TextbookPage>
      <ResonanceSweepPanel
        key={reopenedSweep?.run_id ?? "new"}
        reopened={
          reopenedSweep ? (reopenedSweep.inputs as unknown as StoredSweepInputs) : undefined
        }
      />
    </>
  );
}
