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
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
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
              name: "After taxes and transfers",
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
            "After taxes and transfers": {
              x: l.population,
              y: l.income_before,
            },
          }
        : {},
    [l, changed],
  );
  // Average and marginal tax rates of each group, in the order of the table.
  const rates = useMemo<Data[]>(() => {
    const x = result.groups.map((g) => String(g.rank));
    return [
      {
        type: "bar",
        name: "Average rate",
        x,
        y: result.groups.map((g) => (g.average_tax_rate == null ? null : 100 * g.average_tax_rate)),
        marker: { color: BEFORE },
      },
      {
        type: "bar",
        name: "Marginal rate",
        x,
        y: result.groups.map((g) => 100 * g.marginal_tax_rate),
        marker: { color: "#ea580c" },
      },
    ] as Data[];
  }, [result]);
  const banded = result.parameters.bands != null;
  const differ = result.groups.some(
    (g) => g.average_tax_rate != null && g.marginal_tax_rate - g.average_tax_rate > 1e-12,
  );
  const lorenz = (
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
        policy. B is the area under that curve. The Gini coefficient is <Maths text={"A/(A + B)"} />
        , so more bend means a higher Gini.
        {!changed && " The policy leaves the curve unchanged, so only one curve is drawn."}
      </p>
    </>
  );
  return (
    <GraphTabs>
      <Graph name="Lorenz curve">{lorenz}</Graph>
      <Graph name="Tax rates (HL)">
        <PlotlyChart
          title="Average and marginal tax rate of each group"
          data={rates}
          layout={{
            barmode: "group",
            xaxis: { type: "category", title: { text: "Group (1 is the poorest)" } },
            yaxis: { title: { text: "Tax rate (% of income)" }, rangemode: "tozero" },
          }}
        />
        <p className="note">
          The average rate is the tax a group pays out of its whole income. The marginal rate is the
          tax on one more unit.{" "}
          {banded && !differ
            ? "With these bands the two are the same for every group."
            : banded
              ? "Bands make them different: a higher rate applies only to the income above its limit."
              : "One rate for everyone makes them equal. Choose tax bands to see them separate."}
        </p>
      </Graph>
    </GraphTabs>
  );
}

export function InequalitySummary({ result }: Props) {
  const r = result;
  const t = r.parameters.tax_rate ?? 0;
  const rates = r.groups.flatMap((g) => g.average_tax_rate ?? []);
  // Equal rates can differ in their last digits.
  const progressive = Math.max(...rates) - Math.min(...rates) > 1e-12;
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
        {r.parameters.bands
          ? progressive
            ? "The average rate rises with income, so the tax is progressive. "
            : "Every group pays the same average rate, so with these bands the tax is not progressive. "
          : `Every group pays the same average rate, ${pct(t)}, so the tax is proportional. `}
        The net rate is tax paid minus transfer received, as a share of pre-tax income: negative
        means the group receives more than it pays.
        {r.shares_change &&
          r.transfer_per_group > 0 &&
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
      <p className="note">
        <Maths text={result.method_note} />
      </p>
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
