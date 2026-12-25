"use client";

import { type FormEvent, useEffect, useState } from "react";

import { GAS_LESSON } from "@/lib/lessons/labPhysics";
import { flatRows, pick, takeRows } from "@/lib/lessons/rows";
import {
  ApiError,
  type GasPreset,
  type GasResponse,
  listGasPresets,
  simulateKineticGas,
} from "@/lib/api/client";
import { presetName } from "@/lib/presetName";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import {
  GAS_FIELDS,
  type GasFormValues,
  type GasStart,
  M_HELIUM,
  MAX_SPECIES,
  mostEvents,
  SPECIES_FIELDS,
  SPECIES_KEYS,
  START_OPTIONS,
  type SpeciesKey,
  toGasFormValues,
  toGasRequest,
} from "@/lib/kinetic/gas_fields";
import { removeRow } from "@/lib/workspace/keepFocus";
import { TRY_THIS } from "@/lib/workspace/tryThis";
import { GasAssumptions, GasCharts, GasSummary, GasValidation } from "./GasResults";
import { useLesson } from "./Lesson";
import { Setting } from "./Setting";
import { NumberField } from "./NumberField";
import { PresetButtons } from "./Presets";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { GasScene } from "./animation/GasScene";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";
import { useRefusal } from "./useRefusal";

const MODELS = ["physics.kinetic.gas"] as const;

type SpeciesRow = Record<SpeciesKey, string>;

const SENTENCE_FIELDS = [...GAS_FIELDS, ...Object.values(SPECIES_FIELDS)];

const flat = (f: GasFormValues) => ({
  ...f.values,
  ...flatRows("s", f.species),
  start: String(f.start),
});

/** A kinetic-theory gas of hard discs (roadmap 4.5). */
export function GasLab() {
  const [form, setForm] = useState<GasFormValues>(() => toGasFormValues({}));
  const [presets, setPresets] = useState<GasPreset[]>([]);
  const [presetNote, setPresetNote] = useState<string | null>(null);
  /** The number of events asked for, while the page has lowered it to one the discs leave room for. */
  const [lowered, setLowered] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  const [result, setResult] = useState<GasResponse | null>(null);
  const previous = usePreviousRun(result);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const currentKey = JSON.stringify(form);
  const [apiError, setApiError] = useRefusal(currentKey);
  useStartingRun("physics.kinetic.gas", currentKey, setResult, setResultKey);
  const referenceRun = useReferenceRun();

  const reopened = useReopenedRun(MODELS, (run) => {
    setForm(toGasFormValues(run.inputs as Parameters<typeof toGasFormValues>[0]));
    setLowered(null);
  });

  useEffect(() => {
    let current = true;
    listGasPresets()
      .then((p) => current && setPresets(p))
      .catch(() => current && setPresets([]));
    return () => {
      current = false;
    };
  }, []);

  const fieldErrors = Object.fromEntries(
    GAS_FIELDS.map((f) => [f.name, validateField(f, form.values[f.name] ?? "")]),
  );
  const speciesErrors = form.species.map((s) =>
    Object.fromEntries(SPECIES_KEYS.map((k) => [k, validateField(SPECIES_FIELDS[k], s[k])])),
  );
  const hasErrors =
    Object.values(fieldErrors).some((e) => e !== null) ||
    speciesErrors.some((row) => Object.values(row).some((e) => e !== null));

  // Any edit makes the preset's note out of date.
  const edit = (change: (prev: GasFormValues) => GasFormValues) => {
    setPresetNote(null);
    const next = change(form);
    // More discs leave room for fewer events. The number asked for comes back with fewer discs.
    const typed = next.values.max_events !== form.values.max_events;
    const wanted = typed ? next.values.max_events! : (lowered ?? next.values.max_events!);
    const most = mostEvents(next);
    const over = !typed && most !== null && Number(wanted) > most;
    setLowered(over ? wanted : null);
    const events = over ? String(Math.floor(most / 100) * 100) : wanted;
    setForm({ ...next, values: { ...next.values, max_events: events } });
  };

  const stale = result !== null && resultKey !== currentKey;
  const lesson = useLesson({
    plan: GAS_LESSON,
    defaults: flat(toGasFormValues({})),
    values: flat(form),
    fill: (v) => {
      const [species, rest] = takeRows<SpeciesRow>("s", v);
      edit((prev) => ({
        species,
        values: pick(rest, prev.values),
        start: v.start as GasStart,
      }));
    },
    result,
    stale,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) return;
    const key = currentKey;
    setStatus("running");
    setApiError(null);
    try {
      setResult(await simulateKineticGas({ ...toGasRequest(form), ...lesson.unsaved }));
      setResultKey(key);
    } catch (err) {
      // The server checks the packing fraction, the box, the lattice and the work budget.
      setApiError(err instanceof ApiError ? err.message : "Unexpected error");
    } finally {
      setStatus("idle");
    }
  }

  const field = (f: NumericFieldSpec) => (
    <NumberField
      key={f.name}
      idPrefix="g-"
      field={f}
      value={form.values[f.name] ?? ""}
      error={touched ? (fieldErrors[f.name] ?? null) : null}
      onChange={(v) => edit((prev) => ({ ...prev, values: { ...prev.values, [f.name]: v } }))}
    />
  );

  const setCell = (row: number, k: SpeciesKey, v: string) =>
    edit((prev) => ({
      ...prev,
      species: prev.species.map((s, j) => (j === row ? { ...s, [k]: v } : s)),
    }));

  const addSpecies = () =>
    edit((prev) => ({
      ...prev,
      species: [...prev.species, { count: "20", mass: String(M_HELIUM) } as SpeciesRow],
    }));

  const formView = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      <fieldset>
        <legend>Species (same radius; 2 to 200 discs in all; mass ratio at most 100)</legend>
        {form.species.map((s, row) => (
          <fieldset key={row} aria-label={`Species ${row + 1}`}>
            <legend>Species {row + 1}</legend>
            {SPECIES_KEYS.map((k) => (
              <NumberField
                key={k}
                idPrefix={`s${row + 1}-`}
                field={SPECIES_FIELDS[k]}
                value={s[k]}
                error={touched ? (speciesErrors[row]?.[k] ?? null) : null}
                onChange={(v) => setCell(row, k, v)}
              />
            ))}
            {form.species.length > 1 && (
              <button
                type="button"
                onClick={(e) =>
                  removeRow(e.currentTarget, () =>
                    edit((prev) => ({
                      ...prev,
                      species: prev.species.filter((_, j) => j !== row),
                    })),
                  )
                }
              >
                Remove species {row + 1}
              </button>
            )}
          </fieldset>
        ))}
        {form.species.length < MAX_SPECIES && (
          <button type="button" onClick={addSpecies}>
            Add a second species
          </button>
        )}
        {lowered !== null && (
          <p className="note" role="status">
            With this many discs a run follows fewer events, so Events went down from{" "}
            {Number(lowered).toLocaleString("en")} to{" "}
            {Number(form.values.max_events).toLocaleString("en")}.
          </p>
        )}
        <p className="note">
          An argon atom is about 40 u and a helium atom about 4 u, where 1 u is 1.66 × 10⁻²⁷ kg.
        </p>
      </fieldset>
      <fieldset>
        <legend>Box, temperature and run</legend>
        {GAS_FIELDS.map(field)}
        <Setting
          name="start"
          plain="Whether the atoms start at different speeds or all at the same one."
        >
          <label htmlFor="field-g-start">Starting speeds</label>
          <select
            id="field-g-start"
            name="start"
            value={form.start}
            onChange={(e) => edit((prev) => ({ ...prev, start: e.target.value as GasStart }))}
          >
            {START_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Setting>
      </fieldset>
      <h3 className="examples-title">Or load an example</h3>
      <PresetButtons
        presets={presets.map((p) => ({
          name: presetName(p.id),
          load: () => {
            setForm(toGasFormValues(p.request));
            setLowered(null);
            setPresetNote(p.note);
          },
        }))}
      />
      {presetNote && <p className="note">{presetNote}</p>}
      {apiError && (
        <p className="api-error" role="alert">
          {apiError}
        </p>
      )}
    </form>
  );

  return (
    <Workspace
      lesson={lesson}
      tryThis={TRY_THIS.gas}
      fields={SENTENCE_FIELDS}
      runButton={
        <button type="submit" form="lab-form" disabled={status === "running"}>
          {status === "running" ? "Running…" : "Run simulation"}
        </button>
      }
      parameters={formView}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={stale ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={MODELS} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      scene={
        result && (
          <GasScene
            key={result.metadata.run_id}
            t={result.frames.t}
            x={result.frames.x}
            y={result.frames.y}
            species={result.frames.species}
            radius={result.radius}
            boxWidth={result.box_width}
            boxHeight={result.box_height}
            events={result.events}
          />
        )
      }
      visualisation={result && <GasCharts result={result} />}
      results={result && <GasSummary result={result} />}
      assumptions={result && <GasAssumptions result={result} />}
      validation={result && <GasValidation result={result} />}
      placeholders={{
        visualisation:
          "Pick a preset or set the gas, then run. The discs move here, with graphs of their " +
          "speeds, the pressure and the temperature.",
        results:
          "Run it to see how the pressure compares with an ideal gas (Z), and the temperature.",
        assumptions: "The model's assumptions are listed with every run.",
        validation:
          "Each run checks energy, overlaps and each collision's momentum, then tests the speeds " +
          "against the exact law and, for two species, compares their temperatures.",
      }}
    />
  );
}
