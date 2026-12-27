"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { InterventionResponse } from "@/lib/api/client";
import { guides } from "@/lib/charts/guides";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { named } from "@/lib/foundations/kit/names";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";

const DEMAND = "#2563eb";
const SUPPLY = "#ea580c";
const SHIFTED = "#9a3412";
const POLICY = "#16a34a";
const GOV = "rgba(22, 163, 74, 0.18)";
const DWL = "rgba(220, 38, 38, 0.35)";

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
  percentage_tax: "percentage tax",
  subsidy: "subsidy",
  price_ceiling: "maximum price",
  price_floor: "minimum price",
  minimum_wage: "minimum wage",
};

const money = (x: number) => `$${formatSig(Math.abs(x))}`;

function InterventionChartsView({ result }: Props) {
  const { diagram: g, before: b, after: a } = result;
  const kind = result.summary.kind;
  const wage = kind === "minimum_wage";
  const control = kind === "price_ceiling" || kind === "price_floor" || wage;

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
            kind === "subsidy" ? "Subsidy spending" : "Tax revenue",
            [0, a.quantity_traded, a.quantity_traded, 0],
            [a.producer_price, a.producer_price, a.consumer_price, a.consumer_price],
            GOV,
          ),
          area(
            "Welfare lost",
            [b.quantity_traded, a.quantity_traded, a.quantity_traded],
            [b.consumer_price, a.producer_price, a.consumer_price],
            DWL,
          ),
        );
      } else if (kind === "price_ceiling") {
        const q = a.quantity_supplied;
        traces.push(
          area(
            "Welfare lost",
            [b.quantity_traded, q, q],
            [b.consumer_price, a.consumer_price, (a0 - q) / b0],
            DWL,
          ),
        );
      } else if (wage) {
        const q = a.quantity_demanded;
        const c0 = p.supply_intercept ?? 0;
        traces.push(
          area(
            "Welfare lost",
            // With c > 0 the first c workers would work for nothing, so the supply line has a
            // corner at (c, 0).
            [b.quantity_traded, q, q, ...(q < c0 ? [c0] : [])],
            [
              b.consumer_price,
              a.consumer_price,
              Math.max((q - c0) / (p.supply_slope ?? 1), 0),
              ...(q < c0 ? [0] : []),
            ],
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
      {
        x: g.quantity,
        y: g.demand_price,
        name: wage ? "Employers want" : "Demand",
        mode: "lines",
        line: { color: DEMAND },
      },
      {
        x: g.quantity,
        y: g.supply_price,
        name: wage ? "Workers offer" : "Supply",
        mode: "lines",
        line: { color: SUPPLY },
      },
    );
    if (g.shifted_price) {
      traces.push({
        x: g.quantity,
        y: g.shifted_price,
        name: kind === "subsidy" ? "Supply − subsidy" : "Supply + tax",
        mode: "lines",
        line: { color: SHIFTED, dash: "dash" },
      });
    }
    traces.push({
      x: [b.quantity_traded],
      y: [b.consumer_price],
      name: "Free market",
      mode: "markers",
      marker: { color: INK, size: 9 },
    });
    if (control) {
      // The control's own price, which differs from Pc when the control does not bind.
      const iv = result.parameters.intervention as { price?: number; wage?: number } | undefined;
      const price = iv?.price ?? iv?.wage ?? a.consumer_price;
      traces.push({
        x: [0, Math.max(a.quantity_demanded, a.quantity_supplied)],
        y: [price, price],
        name: wage ? "Minimum wage" : kind === "price_ceiling" ? "Maximum price" : "Minimum price",
        mode: "lines",
        line: { color: POLICY, width: 3 },
      });
      if (result.binding) {
        traces.push({
          x: [a.quantity_demanded, a.quantity_supplied],
          y: [price, price],
          name: wage ? "Without a job" : "Units wanted and offered",
          mode: wage ? "lines+markers" : "markers",
          marker: { color: POLICY, size: 9, symbol: "diamond" },
          line: { color: POLICY, width: 7 },
        });
      }
    } else {
      traces.push({
        x: [a.quantity_traded, a.quantity_traded],
        y: [a.producer_price, a.consumer_price],
        name: "Price buyers pay and sellers keep",
        mode: "lines+markers",
        line: { color: POLICY, width: 3 },
      });
    }
    return traces;
  }, [g, b, a, kind, control, wage, result]);

  // A tax or subsidy moves supply away from where it was; a price control starts at the market price.
  const slide = useMemo((): Record<string, { x: number[]; y: number[] }> => {
    if (g.shifted_price)
      return {
        [kind === "tax" ? "Supply + tax" : "Supply − subsidy"]: {
          x: g.quantity,
          y: g.supply_price,
        },
      };
    const end = Math.max(a.quantity_demanded, a.quantity_supplied);
    return {
      [wage ? "Minimum wage" : kind === "price_ceiling" ? "Maximum price" : "Minimum price"]: {
        x: [0, end],
        y: [b.consumer_price, b.consumer_price],
      },
    };
  }, [g, a, b, kind, wage]);

  const layout = useMemo(() => {
    const [letter, amount] = wage ? ["W", "L"] : ["P", "Q"];
    const price = a.consumer_price;
    const top = Math.max(b.consumer_price, a.consumer_price, a.producer_price);
    // Buyers who hardly react give a line that starts far above every price that matters.
    const height = Math.max(...g.demand_price, ...g.supply_price);
    const range = height > 3 * top ? [0, 2 * top] : undefined;
    const free = {
      x: b.quantity_traded,
      y: b.consumer_price,
      side: `${letter}₁`,
      foot: `${amount}₁`,
    };
    const after = !result.binding
      ? []
      : control
        ? [
            { x: a.quantity_demanded, y: price, side: wage ? "Wm" : "P₂", foot: `${amount}d` },
            { x: a.quantity_supplied, y: price, foot: `${amount}s` },
          ]
        : [
            { x: a.quantity_traded, y: a.consumer_price, side: "Pc", foot: "Q₂" },
            { x: a.quantity_traded, y: a.producer_price, side: "Pp" },
          ];
    return named({
      data,
      names: {
        Demand: "D",
        Supply: "S",
        "Employers want": "D",
        "Workers offer": "S",
        "Supply + tax": "S + tax",
        "Supply − subsidy": "S − subsidy",
      },
      layout: {
        xaxis: {
          title: { text: wage ? "Workers" : "Quantity (units per period)" },
          rangemode: "tozero",
        },
        yaxis: {
          title: { text: wage ? "Wage ($)" : "Price ($)" },
          rangemode: "tozero",
          ...(range && { range }),
        },
        ...guides([...after, free], [Math.max(...g.quantity), range?.[1] ?? height]),
      },
    });
  }, [g, a, b, control, wage, data, result.binding]);

  return (
    <>
      <PlotlyChart
        title={wage ? "Demand and supply of workers" : "Demand and supply with the policy"}
        slide={slide}
        data={data}
        height={360}
        layout={layout}
      />
      <p className="note">
        {result.summary.kind === "price_floor"
          ? "Green shading is what the government pays for the surplus. The welfare lost is not " +
            "shaded: the full results split it into two parts."
          : wage
            ? "The thick green line is the workers who want a job at this wage and can't find one. " +
              "Red is the welfare lost."
            : control
              ? "Red is the welfare lost (deadweight loss). Qd is what buyers want at this price and Qs " +
                "is what sellers offer."
              : "Green shading is the government's revenue or spending. Red is the welfare lost " +
                "(deadweight loss). Pc is what buyers pay and Pp what sellers keep."}
      </p>
    </>
  );
}

/** The same rows for a labour market, where the buyers are employers. */
const WAGE_ROWS: Partial<Record<keyof InterventionResponse["before"], string>> = {
  consumer_price: "Wage employers pay ($)",
  producer_price: "Wage workers get ($)",
  quantity_demanded: "Workers employers want",
  quantity_supplied: "People who want a job",
  quantity_traded: "Workers hired",
  excess_demand: "Too few workers (+) or too few jobs (−)",
  consumer_surplus: "Employers' surplus ($)",
  producer_surplus: "Workers' surplus ($)",
};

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
  const wage = result.summary.kind === "minimum_wage";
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
              <th scope="col">
                <span className="sr-only">Quantity</span>
              </th>
              <th scope="col">Free market</th>
              <th scope="col">With the policy</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([k, label]) => (
              <tr key={k}>
                <th scope="row">{(wage && WAGE_ROWS[k]) || label}</th>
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
                  <th scope="row">
                    <Maths text={"PES / (PES + |PED|)"} />
                  </th>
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
      <p className="note">
        <Maths text={result.method_note} />
      </p>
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
