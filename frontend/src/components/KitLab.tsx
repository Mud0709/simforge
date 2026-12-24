"use client";

import { type FormEvent, type ReactNode, memo, useMemo, useState } from "react";

import { ApiError, simulateKit } from "@/lib/api/client";
import { type NumericFieldSpec, validateField } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { count } from "@/lib/workspace/answers/words";
import { KIT, kitModule } from "@/lib/foundations/kit";
import { readList, startsOf } from "@/lib/foundations/kit/build";
import { named } from "@/lib/foundations/kit/names";
import { decimalCommaWarning } from "@/lib/foundations/quant/descriptive";
import { KIT_PAGES } from "@/lib/foundations/kit/ids";
import {
  type FieldGroup,
  type FormValues,
  type KitField,
  type KitId,
  type KitModule,
  type KitResponse,
  isChoice,
  isList,
} from "@/lib/foundations/kit/types";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { SCENES } from "./foundations";
import { Graph, GraphTabs } from "./GraphTabs";
import { NumberField } from "./NumberField";
import { PlotlyChart } from "./PlotlyChart";
import { ReferenceNotice, ReferenceRunPanel } from "./ReferenceRunPanel";
import { MoreSettings, STALE_INPUTS_NOTE, Workspace, runStatus, usePreviousRun } from "./Workspace";
import { useReferenceRun } from "./useReferenceRun";
import { useReopenedRun } from "./useReopenedRun";
import { useStartingRun } from "./useStartingRun";

type Placed = FieldGroup["fields"][number];
const fieldOf = (p: Placed): KitField => ("field" in p ? p.field : p);
const shown = (p: Placed, v: FormValues) => !("field" in p) || p.when(v);
const fieldsOf = (m: KitModule<KitResponse>) => m.groups.flatMap((g) => g.fields);

const textOf = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v));

/** Form text for every field: a stored value, or the contract's default. */
function toForm(m: KitModule<KitResponse>, stored: Record<string, unknown> = {}): FormValues {
  return Object.fromEntries(
    fieldsOf(m).map((p) => {
      const f = fieldOf(p);
      return [f.name, textOf(stored[f.name] ?? f.default)];
    }),
  );
}

/** The request. A field that is hidden, because the choice above it makes it irrelevant, is sent
 *  at its default, so it can neither block the run nor look like a changed setting. */
function toRequest(m: KitModule<KitResponse>, values: FormValues): Record<string, unknown> {
  return Object.fromEntries(
    fieldsOf(m).map((p) => {
      const f = fieldOf(p);
      const text = shown(p, values) ? values[f.name]! : textOf(f.default);
      return [f.name, isChoice(f) ? text : isList(f) ? readList(text, f).values : Number(text)];
    }),
  );
}

/** The page of one IB Foundations module of the kit, from its definition. */
export function KitLab({ id }: { id: KitId }) {
  const scene = SCENES[id] as ((r: KitResponse) => ReactNode) | undefined;
  const kit = KIT[id] as KitModule<KitResponse>;
  const models = useMemo(() => [id], [id]);
  const [values, setValues] = useState<FormValues>(() => toForm(kit));
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "running">("idle");
  // A refusal is about the settings that were sent: it goes once they change.
  const [refusal, setRefusal] = useState<{ key: string; message: string } | null>(null);
  const [result, setResult] = useState<KitResponse | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const previous = usePreviousRun(result);
  const referenceRun = useReferenceRun();
  const reopened = useReopenedRun(models, (run) => setValues(toForm(kit, run.inputs)));

  const request = toRequest(kit, values);
  const currentKey = JSON.stringify(request);
  useStartingRun(id, currentKey, setResult, setResultKey);
  const apiError = refusal?.key === currentKey ? refusal.message : null;
  const errorOf = (p: Placed): string | null => {
    const f = fieldOf(p);
    if (isChoice(f) || !shown(p, values)) return null;
    const text = values[f.name] ?? "";
    return isList(f) ? readList(text, f).error : validateField(f, text);
  };
  const numeric = useMemo(
    () =>
      fieldsOf(kit)
        .map(fieldOf)
        .filter((f): f is NumericFieldSpec => !isChoice(f) && !isList(f)),
    [kit],
  );

  const cases = useMemo(
    () =>
      fieldsOf(kit)
        .map(fieldOf)
        .filter(isChoice)
        .flatMap((f) => f.options.map((o) => ({ field: f.name, kind: o.value, label: o.label }))),
    [kit],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (fieldsOf(kit).some((p) => errorOf(p) !== null)) return;
    setStatus("running");
    setRefusal(null);
    try {
      setResult(await simulateKit<KitResponse>(`${KIT_PAGES[id]}/simulate`, request));
      setResultKey(currentKey);
    } catch (err) {
      // The server refuses settings outside the model's reach and says what to change.
      const message = err instanceof ApiError ? err.message : "Unexpected error";
      setRefusal({ key: currentKey, message });
    } finally {
      setStatus("idle");
    }
  }

  const set = (name: string) => (v: string) =>
    setValues((prev) => {
      const next = { ...prev, [name]: v };
      return { ...next, ...kit.adjust?.(next, name) } as FormValues;
    });
  const input = (p: Placed) => {
    const f = fieldOf(p);
    if (!shown(p, values)) return null;
    if (isList(f)) {
      const text = values[f.name] ?? "";
      const error = touched ? errorOf(p) : null;
      const hint = decimalCommaWarning(text);
      return (
        <div className="field" key={f.name}>
          <label htmlFor={`field-${f.name}`}>{f.label}</label>
          <textarea
            id={`field-${f.name}`}
            rows={2}
            value={text}
            aria-invalid={error !== null}
            aria-describedby={`note-${f.name}`}
            onChange={(e) => set(f.name)(e.target.value)}
          />
          <p
            className={error ? "field-error" : "note"}
            id={`note-${f.name}`}
            role={error ? "alert" : undefined}
          >
            {error ?? hint ?? `${count(readList(text, f).values.length, "value")} read.`}
          </p>
        </div>
      );
    }
    if (!isChoice(f))
      return (
        <NumberField
          key={f.name}
          field={f}
          value={values[f.name] ?? ""}
          error={touched ? errorOf(p) : null}
          onChange={set(f.name)}
        />
      );
    return (
      <div className="field" key={f.name}>
        <label htmlFor={`field-${f.name}`}>{f.label}</label>
        <select
          id={`field-${f.name}`}
          value={values[f.name]}
          onChange={(e) => set(f.name)(e.target.value)}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const form = (
    <form id="lab-form" onSubmit={onSubmit} noValidate aria-label="Simulation inputs">
      {reopened.note && <p className="note">{reopened.note}</p>}
      {reopened.error && (
        <p className="api-error" role="alert">
          {reopened.error}
        </p>
      )}
      {kit.groups.map((g) =>
        g.more ? (
          <MoreSettings
            key={g.legend}
            title={g.legend}
            invalid={touched && g.fields.some((p) => errorOf(p) !== null)}
          >
            {g.fields.map(input)}
          </MoreSettings>
        ) : (
          <fieldset key={g.legend}>
            <legend>{g.legend}</legend>
            {g.fields.map(input)}
          </fieldset>
        ),
      )}
    </form>
  );

  return (
    <Workspace
      tryThis={typeof kit.tryThis === "function" ? kit.tryThis(values) : kit.tryThis}
      cases={cases}
      fields={numeric}
      scene={result && scene ? scene(result) : null}
      runButton={
        <>
          <button type="submit" form="lab-form" disabled={status === "running"}>
            {status === "running" ? "Running…" : "Run"}
          </button>
          {apiError && (
            <p className="api-error" role="alert">
              {apiError}
            </p>
          )}
        </>
      }
      parameters={form}
      result={result}
      previous={previous}
      status={runStatus(status, result)}
      staleNote={result && resultKey !== currentKey ? STALE_INPUTS_NOTE : null}
      notice={<ReferenceNotice run={referenceRun} current={result} modelIds={models} />}
      reference={
        (result || referenceRun.reference) && (
          <ReferenceRunPanel run={referenceRun} current={result} />
        )
      }
      visualisation={result && <KitCharts result={result} />}
      results={result && <KitResults result={result} />}
      assumptions={
        result && (
          <>
            <EquationsList equations={result.equations} />
            <AssumptionsList assumptions={result.assumptions} />
            <h3>How it is computed</h3>
            <p className="note">{result.method_note}</p>
          </>
        )
      }
      validation={
        result && (
          <>
            <ChecksTable checks={result.checks} />
            <p className="note">
              These checks are for this run only. They show that the numbers follow from the model,
              not that the model matches the real world.
            </p>
          </>
        )
      }
      placeholders={{
        visualisation: kit.before,
        results: "Every number of the run is listed here.",
        assumptions: "What the model takes for granted is listed with every run.",
        validation: "Each run is checked, and the checks are listed here.",
      }}
    />
  );
}

/** Memoised: a graph redraws only when the run changes, not on every keystroke. */
const KitCharts = memo(function KitCharts({ result }: { result: KitResponse }) {
  const charts = useMemo(() => kitModule(result).charts(result), [result]);
  // Economics graphs compare equilibria, so their curves show which way they moved.
  const slide = useMemo(
    () => (result.model.id.startsWith("economy.") ? startsOf(result.lines) : undefined),
    [result],
  );
  return (
    <GraphTabs>
      {charts.map((c) => (
        <Graph key={c.tab} name={c.tab}>
          <PlotlyChart
            title={c.title}
            data={c.data}
            layout={named(c)}
            height={400}
            slide={c.data.some((t) => t.type === "bar") ? undefined : slide}
          />
          {c.note && <p className="note">{c.note}</p>}
        </Graph>
      ))}
    </GraphTabs>
  );
});

const cell = (v: number | string | null) =>
  v === null ? "undefined" : typeof v === "number" ? formatSig(v).replace("-", "−") : v;

function KitResults({ result }: { result: KitResponse }) {
  return (
    <>
      {kitModule(result)
        .tables(result)
        .map((t) => (
          <section key={t.title}>
            <h3>{t.title}</h3>
            <div className="table-scroll">
              <table className="data-table" aria-label={t.title}>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">Quantity</span>
                    </th>
                    {t.columns.map((c) => (
                      <th scope="col" key={c}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map(([label, ...cells]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {cells.map((v, i) => (
                        <td key={i}>{cell(v)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      <CsvDownloads response={result} />
    </>
  );
}
