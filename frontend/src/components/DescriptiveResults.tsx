"use client";

import type { Data } from "plotly.js";
import { memo } from "react";

import type { DescriptiveResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { PlotlyChart } from "./PlotlyChart";
import { Reproducibility } from "./Reproducibility";

type Props = { result: DescriptiveResponse };

const EXACT = "exact, rounded once for display";
const SQRT = "square root of the exact variance (rounding only)";
const f = (x: number) => formatSig(x, 10);

function DescriptiveChartsView({ result: r }: Props) {
  const ib = r.ib;
  const box: Data = {
    type: "box",
    name: "IB box plot",
    orientation: "h",
    y: ["data"],
    q1: [ib.q1],
    median: [r.median],
    q3: [ib.q3],
    lowerfence: [ib.whisker_low],
    upperfence: [ib.whisker_high],
    mean: [r.mean],
    hoverinfo: "x",
  } as Data;
  const inside = r.sorted_values.filter((x) => !ib.outliers.includes(x));
  const dots: Data[] = [
    {
      type: "scatter",
      mode: "markers",
      name: "values",
      x: inside,
      y: inside.map(() => "values"),
      marker: { size: 8, opacity: 0.6 },
    },
    {
      type: "scatter",
      mode: "markers",
      name: "outliers (beyond 1.5 × IQR)",
      x: ib.outliers,
      y: ib.outliers.map(() => "values"),
      marker: { size: 10, symbol: "x" },
    },
  ];
  return (
    <PlotlyChart
      title="Box plot with the IB quartiles (whiskers end at the last values inside the fences; the dashed line is the mean)"
      data={[box, ...dots]}
      layout={{
        xaxis: { title: { text: "value" } },
        yaxis: { automargin: true },
        shapes: [ib.lower_fence, ib.upper_fence].map((x) => ({
          type: "line",
          x0: x,
          x1: x,
          yref: "paper",
          y0: 0,
          y1: 1,
          line: { dash: "dot", width: 1 },
        })),
      }}
    />
  );
}

export const DescriptiveCharts = memo(DescriptiveChartsView);

export function DescriptiveSummary({ result: r }: Props) {
  const ib = r.ib;
  const ip = r.interpolated;
  const modeText =
    r.modes.length === 0
      ? "none (every value occurs once)"
      : `${r.modes.map(f).join(", ")} (${r.mode_count} times each)`;
  const rows: [string, string, string][] = [
    ["Number of values n", String(r.n), "count"],
    ["Mean x̄", f(r.mean), EXACT],
    ["Median", f(r.median), EXACT],
    ["Mode", modeText, "exact count of equal values"],
    ["Minimum, maximum, range", `${f(r.min)}, ${f(r.max)}, ${f(r.range)}`, EXACT],
  ];
  const compare: [string, string, string][] = [
    ["Lower quartile Q₁", f(ib.q1), f(ip.q1)],
    ["Upper quartile Q₃", f(ib.q3), f(ip.q3)],
    ["Interquartile range", f(ib.iqr), f(ip.iqr)],
    ["Variance", `σ² = ${f(ib.variance)}`, `s² = ${f(ip.variance)}`],
    ["Standard deviation", `σ = ${f(ib.standard_deviation)}`, `s = ${f(ip.standard_deviation)}`],
  ];
  const outlierText = ib.outliers.length === 0 ? "none" : ib.outliers.map(f).join(", ");
  const t = r.transformed;
  const p = r.predicted;
  const a = r.scale;
  const transform: [string, string, string, string][] = [
    ["Mean", f(t.mean), f(p.mean), "a x̄ + b"],
    ["Median", f(t.median), f(p.median), "a (median) + b"],
    ["Q₁", f(t.q1), f(p.q1), a < 0 ? "a Q₃ + b (a < 0 flips the order)" : "a Q₁ + b"],
    ["Q₃", f(t.q3), f(p.q3), a < 0 ? "a Q₁ + b" : "a Q₃ + b"],
    ["IQR", f(t.iqr), f(p.iqr), "|a| × IQR (b has no effect)"],
    ["σ", f(t.standard_deviation), f(p.standard_deviation), "|a| × σ (b has no effect)"],
  ];
  return (
    <>
      <div className="table-scroll">
        <table aria-label="Centre and range">
          <thead>
            <tr>
              <th>Statistic</th>
              <th>Value</th>
              <th>How it was obtained</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value, how]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
                <td>{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Two conventions for the spread</h3>
      <div className="table-scroll">
        <table aria-label="Quartiles and spread under both conventions">
          <thead>
            <tr>
              <th>Statistic</th>
              <th>IB (your GDC)</th>
              <th>Interpolated quartiles, sample s (spreadsheets, Quant lab)</th>
            </tr>
          </thead>
          <tbody>
            {compare.map(([label, ibv, ipv]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{ibv}</td>
                <td>{ipv}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Quartiles are {EXACT}; standard deviations are the {SQRT}. IB: Q₁ and Q₃ are the medians of
        the lower and upper halves (with an odd n the median is in neither half), and σ divides by
        n. Interpolated: Q₁ sits a quarter of the way along the ordered list, (n − 1)/4 places from
        the start, between neighbours if needed, and s divides by n − 1.
      </p>
      <p data-testid="outliers">
        <strong>Outliers</strong> (beyond Q₁ − 1.5 × IQR = {f(ib.lower_fence)} or Q₃ + 1.5 × IQR ={" "}
        {f(ib.upper_fence)}): {outlierText}. A value exactly on a fence is not an outlier.
      </p>
      <h3>
        Transformation y = {f(a)} x + {f(r.shift)}
      </h3>
      <div className="table-scroll">
        <table aria-label="Transformation rules">
          <thead>
            <tr>
              <th>Statistic of y</th>
              <th>Recomputed from the new data</th>
              <th>Predicted by the rule</th>
              <th>Rule</th>
            </tr>
          </thead>
          <tbody>
            {transform.map(([label, now, rule, text]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{now}</td>
                <td>{rule}</td>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{r.method_note}</p>
      <CsvDownloads response={r} />
    </>
  );
}

export function DescriptiveValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <Reproducibility metadata={result.metadata} />
    </>
  );
}

export function DescriptiveAssumptions({ result }: Props) {
  return (
    <>
      <p className="note">
        {result.model.name} · v{result.model.version}
      </p>
      <AssumptionsList assumptions={result.assumptions} />
    </>
  );
}
