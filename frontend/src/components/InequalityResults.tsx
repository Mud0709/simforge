"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { InequalityResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { PlotlyChart } from "./PlotlyChart";

const EQUALITY = "#64748b";
const BEFORE = "#2563eb";
const AFTER = "#16a34a";

type Props = { result: InequalityResponse };

/** A fraction as a percentage to 3 significant figures, or "undefined" for null. */
function pct(v: number | null | undefined): string {
  return v === null || v === undefined ? "undefined" : `${formatSig(v * 100, 3)} %`;
}

function InequalityChartsView({ result }: Props) {
  const l = result.lorenz;
  // Decided by the server from the inputs (t > 0, s > 0, unequal incomes), not by comparing
  // two rounded Ginis, which can differ in the last bit when nothing has changed.
  const changed = result.shares_change;
  const data = useMemo<Data[]>(
    () => [
      {
        x: [0, 1],
        y: [0, 1],
        name: "Line of perfect equality",
        mode: "lines",
        line: { color: EQUALITY, dash: "dash" },
      },
      {
        x: l.population,
        y: l.income_before,
        name: "Before taxes and transfers",
        mode: "lines+markers",
        line: { color: BEFORE },
        fill: "tonexty",
        fillcolor: "rgba(37, 99, 235, 0.12)",
      },
      ...(changed
        ? [
            {
              x: l.population,
              y: l.income_after,
              name: "After taxes and transfers (disposable income)",
              mode: "lines+markers" as const,
              line: { color: AFTER },
            },
          ]
        : []),
    ],
    [l, changed],
  );
  // The policy bends the curve from where it was before.
  const slide = useMemo(
    (): Record<string, { x: number[]; y: number[] }> =>
      changed
        ? {
            "After taxes and transfers (disposable income)": {
              x: l.population,
              y: l.income_before,
            },
          }
        : {},
    [l, changed],
  );
  return (
    <>
      <PlotlyChart
        title="Lorenz curve"
        slide={slide}
        data={data}
        height={380}
        layout={{
          xaxis: { title: { text: "Cumulative share of households" }, range: [0, 1] },
          yaxis: { title: { text: "Cumulative share of income" }, range: [0, 1] },
        }}
      />
      <p className="note">
        Shaded area A is between the line of perfect equality and the Lorenz curve before the
        policy. B is the area under that curve. The Gini coefficient is A/(A + B), so more bend
        means a higher Gini.
        {!changed && " The policy leaves the curve unchanged, so only one curve is drawn."}
      </p>
    </>
  );
}

export function InequalitySummary({ result }: Props) {
  const r = result;
  const t = r.parameters.tax_rate ?? 0;
  return (
    <>
      <IllustrativeNote note={r.illustrative_note} />
      <h3>Gini coefficient</h3>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Quantity</span>
              </th>
              <th scope="col">Before taxes and transfers</th>
              <th scope="col">After</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Gini coefficient G (grouped, exact formula)</th>
              <td data-testid="gini-before">{formatSig(r.gini_before, 3)}</td>
              <td data-testid="gini-after">{formatSig(r.gini_after, 3)}</td>
            </tr>
            <tr>
              <th scope="row">Gini index (G × 100)</th>
              <td>{formatSig(r.gini_before * 100, 3)}</td>
              <td>{formatSig(r.gini_after * 100, 3)}</td>
            </tr>
            <tr>
              <th scope="row">Poorest group&apos;s share of income</th>
              <td>{pct(r.groups[0]?.share_before)}</td>
              <td>{pct(r.groups[0]?.share_after)}</td>
            </tr>
            <tr>
              <th scope="row">Richest group&apos;s share of income</th>
              <td>{pct(r.groups.at(-1)?.share_before)}</td>
              <td>{pct(r.groups.at(-1)?.share_after)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p data-testid="policy-note">{r.policy_note}</p>
      <p className="note">
        With {r.groups.length} equal groups the Gini can be at most {formatSig(r.max_gini, 3)} (all
        income in the top group). It treats everyone in a group as equal, so it is a lower bound on
        the Gini of the whole population.
      </p>
      {r.sorted_note && <p className="note">{r.sorted_note}</p>}

      <h3>Each group (poorest first)</h3>
      <p>
        Tax revenue {formatSig(r.tax_revenue, 4)}; each group receives a transfer of{" "}
        {formatSig(r.transfer_per_group, 4)}.
      </p>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">Share before</th>
              <th scope="col">Share after</th>
              <th scope="col">Average tax rate (HL)</th>
              <th scope="col">Net rate after the transfer</th>
              <th scope="col">Marginal tax rate (HL)</th>
            </tr>
          </thead>
          <tbody>
            {r.groups.map((g) => (
              <tr key={g.rank}>
                <th scope="row">{g.rank}</th>
                <td>{pct(g.share_before)}</td>
                <td>{pct(g.share_after)}</td>
                <td>{pct(g.average_tax_rate)}</td>
                <td data-testid={`net-rate-${g.rank}`}>{pct(g.net_rate)}</td>
                <td>{pct(g.marginal_tax_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.rate_note && <p className="note">{r.rate_note}</p>}
      <p className="note">
        Every group pays the same average rate, {pct(t)}, so the tax is proportional. The net rate
        is tax paid minus transfer received, as a share of pre-tax income: negative means the group
        receives more than it pays.
        {r.shares_change &&
          " Because the transfer is the same amount for everyone, the net rate rises with " +
            "income, so tax and transfer together are progressive in net terms."}
      </p>
      <CsvDownloads response={r} />
    </>
  );
}

export function InequalityAssumptions({ result }: Props) {
  return (
    <>
      <EquationsList equations={result.equations} />
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">{result.method_note}</p>
    </>
  );
}

export function InequalityValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        These checks describe this run only. They are model identities: they show the code follows
        the stated model, not that real economies behave this way.
      </p>
    </>
  );
}

/** Memoised: the chart redraws only when the result changes, not on every keystroke. */
export const InequalityCharts = memo(InequalityChartsView);
