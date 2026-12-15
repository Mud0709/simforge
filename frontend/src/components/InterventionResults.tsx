"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { InterventionResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { PlotlyChart } from "./PlotlyChart";
import { alpha } from "@/lib/theme/tokens";

const DEMAND = "var(--series-1)";
const SUPPLY = "var(--series-2)";
const SHIFTED = "var(--series-6)";
const POLICY = "var(--series-3)";
const GOV = alpha("var(--series-3)", 0.18);
const DWL = alpha("var(--series-4)", 0.35);

/** A closed, shaded polygon (no hover: the table gives the values). */
function area(name: string, x: number[], y: number[], color: string): Data {
  return {
    x: [...x, x[0] ?? 0],
    y: [...y, y[0] ?? 0],
    name,
    mode: "lines",
    fill: "toself",
    fillcolor: color,
    line: { width: 0 },
    hoverinfo: "skip",
  };
}

type Props = { result: InterventionResponse };

const KIND_NAMES: Record<string, string> = {
  tax: "tax",
  subsidy: "subsidy",
  price_ceiling: "maximum price",
  price_floor: "minimum price",
};

const money = (x: number) => `$${formatSig(Math.abs(x))}`;

/** One plain sentence on what the policy did, from the run's own numbers. */
export function interventionSentence(r: InterventionResponse): string {
  const { before: b, after: a, incidence: inc } = r;
  const kind = r.summary.kind;
  if (!r.binding) {
    return (
      `This ${KIND_NAMES[kind]} does not bind: the free-market price ${money(b.consumer_price)} ` +
      `already satisfies it, so nothing changes.`
    );
  }
  if ((kind === "tax" || kind === "subsidy") && inc) {
    // Shown as a whole percentage, kept inside 1-99% because the share is strictly between.
    const buyers = Math.min(99, Math.max(1, Math.round(inc.consumer_share * 100)));
    const tax = kind === "tax";
    return (
      `Buyers pay ${money(a.consumer_price - b.consumer_price)} ${tax ? "more" : "less"} per ` +
      `unit and sellers keep ${money(a.producer_price - b.producer_price)} ` +
      `${tax ? "less" : "more"}, so buyers ${tax ? "bear" : "receive"} about ${buyers}% of the ` +
      `${kind}. Quantity ${tax ? "falls" : "rises"} from ${formatSig(b.quantity_traded)} to ` +
      `${formatSig(a.quantity_traded)} units, and ${money(a.deadweight_loss)} of welfare is lost.`
    );
  }
  if (kind === "price_ceiling") {
    return (
      `At the maximum price buyers want ${formatSig(a.quantity_demanded)} units but sellers ` +
      `offer only ${formatSig(a.quantity_supplied)}: a shortage of ` +
      `${formatSig(a.excess_demand)} units, and ${money(a.deadweight_loss)} of welfare is lost.`
    );
  }
  // The model's floor: the government buys the surplus at the floor price (a stated choice).
  return (
    `At the minimum price sellers offer ${formatSig(a.quantity_supplied)} units but buyers want ` +
    `only ${formatSig(a.quantity_demanded)}: the government buys the surplus of ` +
    `${formatSig(-a.excess_demand)} units for ${money(a.government_balance)}, and ` +
    `${money(a.deadweight_loss)} of welfare is lost.`
  );
}

function InterventionChartsView({ result }: Props) {
  const { diagram: g, before: b, after: a } = result;
  const kind = result.summary.kind;
  const control = kind === "price_ceiling" || kind === "price_floor";

  const data = useMemo<Data[]>(() => {
    const traces: Data[] = [];
    const p = result.parameters;
    const a0 = p.demand_intercept ?? 0;
    const b0 = p.demand_slope ?? 1;
    if (result.binding) {
      // Shaded areas, exact for straight lines: the government's revenue or spending and the
      // deadweight-loss triangle between value (demand) and cost (supply).
      if (!control) {
        traces.push(
          area(
            kind === "tax" ? "Tax revenue" : "Subsidy spending",
            [0, a.quantity_traded, a.quantity_traded, 0],
            [a.producer_price, a.producer_price, a.consumer_price, a.consumer_price],
            GOV,
          ),
          area(
            "Deadweight loss",
            [b.quantity_traded, a.quantity_traded, a.quantity_traded],
            [b.consumer_price, a.producer_price, a.consumer_price],
            DWL,
          ),
        );
      } else if (kind === "price_ceiling") {
        const q = a.quantity_supplied;
        traces.push(
          area(
            "Deadweight loss",
            [b.quantity_traded, q, q],
            [b.consumer_price, a.consumer_price, (a0 - q) / b0],
            DWL,
          ),
        );
      } else {
        traces.push(
          area(
            "Government purchase",
            [a.quantity_demanded, a.quantity_supplied, a.quantity_supplied, a.quantity_demanded],
            [0, 0, a.consumer_price, a.consumer_price],
            GOV,
          ),
        );
      }
    }
    traces.push(
      { x: g.quantity, y: g.demand_price, name: "D", mode: "lines", line: { color: DEMAND } },
      { x: g.quantity, y: g.supply_price, name: "S", mode: "lines", line: { color: SUPPLY } },
    );
    if (g.shifted_price) {
      traces.push({
        x: g.quantity,
        y: g.shifted_price,
        name: kind === "tax" ? "S + tax" : "S − subsidy",
        mode: "lines",
        line: { color: SHIFTED, dash: "dash" },
      });
    }
    traces.push({
      x: [b.quantity_traded],
      y: [b.consumer_price],
      name: "Free market",
      mode: "markers",
      marker: { color: "var(--fg)", size: 9 },
    });
    if (control) {
      // The control's own price, which differs from Pc when the control does not bind.
      const iv = result.parameters.intervention as { price?: number } | undefined;
      const price = iv?.price ?? a.consumer_price;
      traces.push({
        x: [0, Math.max(a.quantity_demanded, a.quantity_supplied)],
        y: [price, price],
        name: kind === "price_ceiling" ? "Maximum price" : "Minimum price",
        mode: "lines",
        line: { color: POLICY, width: 3 },
      });
      if (result.binding) {
        traces.push({
          x: [a.quantity_demanded, a.quantity_supplied],
          y: [price, price],
          name: "Qd and Qs",
          mode: "markers",
          marker: { color: POLICY, size: 9, symbol: "diamond" },
        });
      }
    } else {
      traces.push({
        x: [a.quantity_traded, a.quantity_traded],
        y: [a.producer_price, a.consumer_price],
        name: "Pc and Pp",
        mode: "lines+markers",
        line: { color: POLICY, width: 3 },
      });
    }
    return traces;
  }, [g, b, a, kind, control, result]);

  return (
    <>
      <PlotlyChart
        title="Demand and supply with the policy"
        data={data}
        height={360}
        layout={{
          xaxis: { title: { text: "Quantity (units per period)" }, rangemode: "tozero" },
          yaxis: { title: { text: "Price ($)" }, rangemode: "tozero" },
        }}
      />
      <p className="note">
        {result.summary.kind === "price_floor"
          ? "Green shading is what the government pays for the surplus. The floor's deadweight " +
            "loss is not shaded: the table below splits it into its two parts."
          : "Green shading is the government's revenue or spending; red is the deadweight loss."}
      </p>
      <p className="note" data-testid="intervention-sentence">
        {interventionSentence(result)}
      </p>
    </>
  );
}

type State = InterventionResponse["before"];
const ROWS: [keyof State, string][] = [
  ["consumer_price", "Price buyers pay Pc ($)"],
  ["producer_price", "Price sellers keep Pp ($)"],
  ["quantity_demanded", "Quantity demanded"],
  ["quantity_supplied", "Quantity supplied"],
  ["quantity_traded", "Quantity bought"],
  ["excess_demand", "Shortage (+) or surplus (−)"],
  ["consumer_surplus", "Consumer surplus ($)"],
  ["producer_surplus", "Producer surplus ($)"],
  ["government_balance", "Government: revenue (+) or spending (−) ($)"],
  ["total_welfare", "Total welfare ($)"],
  ["deadweight_loss", "Deadweight loss ($)"],
];

export function InterventionSummary({ result }: Props) {
  const { before: b, after: a, incidence: inc, floor_loss: fl } = result;
  return (
    <>
      <IllustrativeNote note={result.illustrative_note} />
      <p>
        The {KIND_NAMES[result.summary.kind]}{" "}
        <strong data-testid="binding">{result.binding ? "binds" : "does not bind"}</strong>
        {result.allocation !== "none" &&
          ` and the market ${result.allocation === "under" ? "under" : "over"}-allocates resources`}
        .
      </p>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col"></th>
              <th scope="col">Free market</th>
              <th scope="col">With the policy</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([k, label]) => (
              <tr key={k}>
                <th scope="row">{label}</th>
                <td>{formatSig(b[k] as number)}</td>
                <td data-testid={`after-${k}`}>
                  {formatSig(a[k] as number)}
                  {k === "deadweight_loss" &&
                    a.deadweight_loss < 0 &&
                    " (below 0 only through rounding)"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Every number is exact for these straight-line curves (closed-form formulas and areas of
        triangles and trapezia), up to the computer&apos;s rounding.
      </p>
      {inc && (
        <>
          <h3>Who bears it (incidence)</h3>
          <div className="table-scroll">
            <table className="data-table">
              <tbody>
                <tr>
                  <th scope="row">Buyers&apos; share</th>
                  <td data-testid="consumer-share">{formatSig(inc.consumer_share)}</td>
                  <td>from the price change, formula</td>
                </tr>
                <tr>
                  <th scope="row">Sellers&apos; share</th>
                  <td>{formatSig(inc.producer_share)}</td>
                  <td>1 − buyers&apos; share</td>
                </tr>
                <tr>
                  <th scope="row">PED and PES at the free equilibrium</th>
                  <td>
                    {formatSig(inc.ped_point)} and {formatSig(inc.pes_point)}
                  </td>
                  <td>point elasticities (HL)</td>
                </tr>
                <tr>
                  <th scope="row">PES / (PES + |PED|)</th>
                  <td>{formatSig(inc.elasticity_form)}</td>
                  <td>the same share from elasticities</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="note">
            The more inelastic side bears more of a tax, whichever side the law makes pay.
          </p>
        </>
      )}
      {fl && (
        <>
          <h3>Where the floor&apos;s loss comes from</h3>
          <p>
            Lost consumption {money(fl.lost_consumption)} plus the cost of producing the units the
            government buys and nobody consumes, {money(fl.wasted_production)}.
          </p>
        </>
      )}
      <CsvDownloads response={result} />
    </>
  );
}

export function InterventionAssumptions({ result }: Props) {
  return (
    <>
      <EquationsList equations={result.equations} />
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">{result.method_note}</p>
    </>
  );
}

export function InterventionValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        These checks describe this run only. They are model identities: they show the code follows
        the stated model, not that real markets behave this way.
      </p>
    </>
  );
}

/** Memoised: the chart redraws only when the result changes, not on every keystroke. */
export const InterventionCharts = memo(InterventionChartsView);
