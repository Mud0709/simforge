"use client";

import type { Data, Layout } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsUncertaintyResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { OPERATIONS, roundResult } from "@/lib/foundations/uncertainty/fields";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { PlotlyChart } from "./PlotlyChart";

const SAMPLE = "rgba(100, 116, 139, 0.55)";
const IB = "#2563eb";
const EXACT = "#ea580c";

type Props = { result: FoundationsUncertaintyResponse };

const pct = (x: number | null | undefined) => (x == null ? "—" : `${formatSig(100 * x, 3)} %`);

function symbol(r: FoundationsUncertaintyResponse): string {
  const op = r.parameters.operation ?? "multiply";
  return OPERATIONS.find((o) => o.op === op)?.symbol ?? op;
}

/** The IB rule written out step by step, from the run's own numbers. */
export function ibSteps(r: FoundationsUncertaintyResponse): string[] {
  const p = r.parameters;
  const u = r.result;
  const op = p.operation ?? "multiply";
  const da = p.delta_a ?? 0;
  const db = p.delta_b ?? 0;
  if (op === "add" || op === "subtract") {
    return [
      `Absolute uncertainties add, for a difference too: Δf = Δa + Δb = ${formatSig(da)} + ` +
        `${formatSig(db)} = ${formatSig(u.ib_absolute)}.`,
      u.ib_fractional == null
        ? "As a percentage it is undefined, because f = 0."
        : `As a percentage of f = ${formatSig(u.value)}: ${pct(u.ib_fractional)}.`,
    ];
  }
  if (op === "power") {
    const n = p.exponent ?? 2;
    return [
      `Fractional (relative) uncertainty of a: Δa/a = ${formatSig(u.fractional_a ?? 0, 4)} ` +
        `(${pct(u.fractional_a)}).`,
      `A power multiplies it by |n|: Δf/f = ${formatSig(Math.abs(n))} × ` +
        `${formatSig(u.fractional_a ?? 0, 4)} = ${formatSig(u.ib_fractional ?? 0, 4)} ` +
        `(${pct(u.ib_fractional)}).`,
      `Absolute: Δf = ${formatSig(u.ib_fractional ?? 0, 4)} × ${formatSig(Math.abs(u.value))} ` +
        `= ${formatSig(u.ib_absolute)}.`,
    ];
  }
  return [
    `Fractional (relative) uncertainties: Δa/a = ${formatSig(u.fractional_a ?? 0, 4)} ` +
      `(${pct(u.fractional_a)}), Δb/b = ${formatSig(u.fractional_b ?? 0, 4)} ` +
      `(${pct(u.fractional_b)}).`,
    `For ${op === "multiply" ? "a product" : "a quotient"} they add: Δf/f = ` +
      `${formatSig(u.ib_fractional ?? 0, 4)} (${pct(u.ib_fractional)}).`,
    `Absolute: Δf = ${formatSig(u.ib_fractional ?? 0, 4)} × ${formatSig(Math.abs(u.value))} = ` +
      `${formatSig(u.ib_absolute)}.`,
  ];
}

/** One plain sentence on the run, from its own numbers. */
export function uncertaintySentence(r: FoundationsUncertaintyResponse): string {
  const u = r.result;
  const rounded = roundResult(u.value, u.ib_absolute);
  const ib = `By the IB rule, ${symbol(r)} = ${formatSig(u.value)} ± ${formatSig(u.ib_absolute)}`;
  const shown = rounded ? ` (written ${rounded[0]} ± ${rounded[1]})` : "";
  const op = r.parameters.operation ?? "multiply";
  // For +, − and a power of 1 the rule is exact (proved: the result is linear in each value);
  // rounding in ib_gap must not say otherwise.
  const gap =
    op === "add" || op === "subtract" || (op === "power" && r.parameters.exponent === 1)
      ? "exactly the true worst case"
      : `the true worst case is ${formatSig(u.exact_deviation, 4)}, ` +
        `${formatSig((100 * u.ib_gap) / u.ib_absolute, 2)} % more, because the rule drops small ` +
        `second-order terms`;
  return (
    `${ib}${shown}: ${gap}. A typical result lies much closer: the random sample's standard ` +
    `deviation is ${formatSig(u.mc_sd, 3)}, about ${formatSig((100 * u.mc_sd) / u.ib_absolute, 2)} ` +
    `% of the IB range.`
  );
}

function UncertaintyChartView({ result }: Props) {
  const u = result.result;
  const data = useMemo<Data[]>(() => {
    const e = u.histogram.edges;
    const centres = u.histogram.counts.map((_, i) => ((e[i] ?? 0) + (e[i + 1] ?? 0)) / 2);
    const width = (e[1] ?? 0) - (e[0] ?? 0);
    return [
      {
        type: "bar",
        x: centres,
        y: u.histogram.counts,
        width,
        name: "Random sample",
        marker: { color: SAMPLE },
      },
      {
        x: [
          u.value - u.ib_absolute,
          u.value - u.ib_absolute,
          null,
          u.value + u.ib_absolute,
          u.value + u.ib_absolute,
        ],
        y: [0, 1, null, 0, 1],
        yaxis: "y2",
        mode: "lines",
        name: "IB range f ± Δf",
        line: { color: IB, width: 2, dash: "dash" },
      },
      {
        x: [u.exact_min, u.exact_min, null, u.exact_max, u.exact_max],
        y: [0, 1, null, 0, 1],
        yaxis: "y2",
        mode: "lines",
        name: "True worst case",
        line: { color: EXACT, width: 2 },
      },
    ];
  }, [u]);
  const layout: Partial<Layout> = {
    xaxis: { title: { text: `Result f = ${symbol(result)}` } },
    yaxis: { title: { text: "How many sampled results" }, rangemode: "tozero" },
    yaxis2: { overlaying: "y", range: [0, 1], visible: false },
    bargap: 0,
  };
  return (
    <>
      <PlotlyChart title="Where the results land" data={data} height={340} layout={layout} />
      <p className="note" data-testid="uncertainty-sentence">
        {uncertaintySentence(result)}
      </p>
    </>
  );
}

export function UncertaintySummary({ result }: Props) {
  const u = result.result;
  const rounded = roundResult(u.value, u.ib_absolute);
  return (
    <>
      <h3>The IB rule, step by step</h3>
      <ol data-testid="ib-steps">
        {ibSteps(result).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {rounded && (
        <p data-testid="ib-rounded">
          Written as a result: {symbol(result)} = {rounded[0]} ± {rounded[1]}. Rounding the
          uncertainty to one significant figure (two when it starts with 1) is a common convention;
          the IB asks for an appropriate number of significant figures.
        </p>
      )}
      <h3>Three answers to two questions</h3>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Answer</th>
              <th scope="col">Value</th>
              <th scope="col">What it answers</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">IB rule Δf</th>
              <td data-testid="ib-absolute">
                {formatSig(u.ib_absolute)} ({pct(u.ib_fractional)})
              </td>
              <td>How far can the result be off? A first-order estimate (IB).</td>
            </tr>
            <tr>
              <th scope="row">True worst case</th>
              <td data-testid="exact-deviation">
                {formatSig(u.exact_deviation)} (range {formatSig(u.exact_min)} to{" "}
                {formatSig(u.exact_max)})
              </td>
              <td>The same question, answered exactly from the corners of the ranges.</td>
            </tr>
            <tr>
              <th scope="row">Typical spread: quadrature</th>
              <td>{formatSig(u.quadrature_sd)}</td>
              <td>How far is it off typically? First order (beyond the IB syllabus).</td>
            </tr>
            <tr>
              <th scope="row">Typical spread: random sample</th>
              <td data-testid="mc-sd">{formatSig(u.mc_sd)}</td>
              <td>
                The same question, by sampling {formatSig(result.parameters.samples ?? 0)} pairs
                (exact value {formatSig(u.exact_sd)}).
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {result.notes.map((n) => (
        <p key={n} className="note">
          {n}
        </p>
      ))}
      <CsvDownloads response={result} />
    </>
  );
}

export function UncertaintyAssumptions({ result }: Props) {
  return <AssumptionsList assumptions={result.assumptions} />;
}

export function UncertaintyValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        The two statistical checks can fail by chance, about once in a million runs, a little more
        often for very lopsided results, even when the code is right. The others cannot.
      </p>
    </>
  );
}

/** Memoised: the chart redraws only when the result changes, not on every keystroke. */
export const UncertaintyChart = memo(UncertaintyChartView);
