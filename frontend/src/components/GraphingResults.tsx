"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsGraphingResponse } from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";

const POINTS = INK;
const BEST = "#64748b";
const MAX = "#2563eb";
const MIN = "#ea580c";

type Props = { result: FoundationsGraphingResponse };
type LineT = { gradient: number; intercept: number };

/** The maximum- and minimum-gradient lines shown: exact when a line fits, else the fallback. */
export function extremes(r: FoundationsGraphingResponse): { hi: LineT; lo: LineT; exact: boolean } {
  const g = r.result;
  if (g.max_line && g.min_line) return { hi: g.max_line, lo: g.min_line, exact: true };
  return { hi: g.fallback_max!, lo: g.fallback_min!, exact: false };
}

function lineXs(xs: number[]): [number, number] {
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const span = hi - lo;
  // Reach x = 0 when the data start near it, so the intercept shows; otherwise pad a little.
  const start = lo > 0 && lo <= span ? 0 : lo - 0.05 * span;
  return [start, hi + 0.05 * span];
}

function GraphingChartView({ result }: Props) {
  const g = result.result;
  const data = useMemo<Data[]>(() => {
    const pts = result.parameters.points ?? [];
    const xs = pts.map((p) => p.x);
    const [x0, x1] = lineXs(xs);
    const { hi, lo, exact } = extremes(result);
    const line = (l: LineT, name: string, color: string, dash: string): Data => ({
      x: [x0, x1],
      y: [l.gradient * x0 + l.intercept, l.gradient * x1 + l.intercept],
      mode: "lines",
      name,
      line: { color, width: 2, dash: dash as "solid" },
    });
    return [
      {
        x: xs,
        y: pts.map((p) => p.y),
        mode: "markers",
        name: "Data with error bars",
        marker: { color: POINTS, size: 7 },
        error_y: { type: "data", array: pts.map((p) => p.delta_y), visible: true, color: POINTS },
      },
      line(
        hi,
        exact ? "Maximum-gradient line" : "Rough guide: maximum gradient",
        MAX,
        exact ? "solid" : "dot",
      ),
      line(
        lo,
        exact ? "Minimum-gradient line" : "Rough guide: minimum gradient",
        MIN,
        exact ? "solid" : "dot",
      ),
      line(g.least_squares, "Best-fit line", BEST, "dash"),
    ];
  }, [g, result]);
  return (
    <>
      <PlotlyChart
        title="Data, error bars and lines"
        data={data}
        height={380}
        layout={{ xaxis: { title: { text: "x" } }, yaxis: { title: { text: "y" } } }}
      />
    </>
  );
}

export function GraphingSummary({ result }: Props) {
  const g = result.result;
  const { hi, lo, exact } = extremes(result);
  const m = g.least_squares.gradient;
  return (
    <>
      <h3>Gradient and intercept</h3>
      <div className="table-scroll">
        <table className="data-table">
          <tbody>
            <tr>
              <th scope="row">
                {exact
                  ? "Maximum-gradient line through every bar"
                  : "Rough guide: maximum gradient"}
              </th>
              <td data-testid="max-gradient">
                gradient {formatSig(hi.gradient)}, intercept {formatSig(hi.intercept)}
              </td>
            </tr>
            <tr>
              <th scope="row">
                {exact
                  ? "Minimum-gradient line through every bar"
                  : "Rough guide: minimum gradient"}
              </th>
              <td data-testid="min-gradient">
                gradient {formatSig(lo.gradient)}, intercept {formatSig(lo.intercept)}
              </td>
            </tr>
            <tr>
              <th scope="row">
                <Maths text={"Gradient uncertainty Δm = (m_max − m_min)/2"} />
              </th>
              <td data-testid="gradient-uncertainty">
                {formatSig(g.gradient_uncertainty)}
                {m !== 0 && ` (${formatSig((100 * g.gradient_uncertainty) / Math.abs(m), 3)} %)`}
              </td>
            </tr>
            <tr>
              <th scope="row">Other convention: largest gap from the best-fit gradient</th>
              <td>{formatSig(g.gradient_uncertainty_largest_gap)}</td>
            </tr>
            <tr>
              <th scope="row">
                <Maths text={"Intercept uncertainty Δc = |c_max − c_min|/2"} />
              </th>
              <td>{formatSig(g.intercept_uncertainty)}</td>
            </tr>
            <tr>
              <th scope="row">Least-squares line (extension, not in the IB guide)</th>
              <td data-testid="least-squares">
                gradient {formatSig(m)} ± {formatSig(g.gradient_se, 3)} (standard error), intercept{" "}
                {formatSig(g.least_squares.intercept)} ± {formatSig(g.intercept_se, 3)}
              </td>
            </tr>
            <tr>
              <th scope="row">Does the least-squares line pass through every bar?</th>
              <td>{g.ls_fits_all ? "yes" : "no"}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {result.notes.map((n) => (
        <p key={n} className="note">
          <Maths text={n} />
        </p>
      ))}
      <CsvDownloads response={result} />
    </>
  );
}

export function GraphingAssumptions({ result }: Props) {
  return <AssumptionsList assumptions={result.assumptions} />;
}

export function GraphingValidation({ result }: Props) {
  return <ChecksTable checks={result.checks} />;
}

/** Memoised: the chart redraws only when the result changes, not on every keystroke. */
export const GraphingChart = memo(GraphingChartView);
