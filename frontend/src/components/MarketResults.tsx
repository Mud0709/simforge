"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { MarketResponse } from "@/lib/api/client";
import { INK } from "@/lib/charts/ink";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { EquationsList } from "./EquationsList";
import { IllustrativeNote } from "./IllustrativeNote";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";

type MarketState = MarketResponse["before"];

const DEMAND = "#2563eb";
const SUPPLY = "#ea580c";
const BEFORE = "#94a3b8";
const PRICE = "#16a34a";

type Props = { result: MarketResponse };

/** The demand line from the quantity axis (P = 0) to the choke price: two exact endpoints. */
function demandLine(m: MarketState): { x: number[]; y: number[] } {
  return { x: [m.demand_intercept, 0], y: [0, m.choke_price] };
}

/** The supply line from where it starts (P = max(−c/d, 0)) up to the top of the chart. */
function supplyLine(m: MarketState, d: number, top: number): { x: number[]; y: number[] } {
  const start = m.supply_start_price;
  return {
    x: [m.supply_intercept + d * start, m.supply_intercept + d * top],
    y: [start, top],
  };
}

function MarketChartsView({ result }: Props) {
  const { diagram: g, before, after, at_price: at, demand_elasticity: ped } = result;
  // Always present in a response (the server echoes every input with its default filled in).
  const d = result.parameters.supply_slope ?? 0;
  const top = g.price[g.price.length - 1] ?? 0;
  const shifted =
    before.demand_intercept !== after.demand_intercept ||
    before.supply_intercept !== after.supply_intercept;

  const diagram = useMemo<Data[]>(() => {
    const traces: Data[] = [];
    if (shifted) {
      traces.push(
        {
          ...demandLine(before),
          name: "Demand before",
          mode: "lines",
          line: { color: BEFORE, dash: "dash" },
        },
        {
          ...supplyLine(before, d, top),
          name: "Supply before",
          mode: "lines",
          line: { color: BEFORE, dash: "dot" },
        },
      );
    }
    traces.push(
      { ...demandLine(after), name: "Demand", mode: "lines", line: { color: DEMAND } },
      { ...supplyLine(after, d, top), name: "Supply", mode: "lines", line: { color: SUPPLY } },
      {
        x: shifted
          ? [before.equilibrium_quantity, after.equilibrium_quantity]
          : [after.equilibrium_quantity],
        y: shifted
          ? [before.equilibrium_price, after.equilibrium_price]
          : [after.equilibrium_price],
        name: "Equilibrium",
        mode: "markers",
        marker: { color: INK, size: 9 },
      },
    );
    if (at.situation !== "equilibrium") {
      traces.push({
        x: [at.quantity_supplied, at.quantity_demanded],
        y: [at.price, at.price],
        name: at.situation === "shortage" ? "Shortage" : "Surplus",
        mode: "lines+markers",
        line: { color: PRICE, width: 4 },
      });
    }
    return traces;
  }, [before, after, at, shifted, d, top]);

  // The shift this run asked for: each curve starts where it was before.
  const slide = useMemo(
    () =>
      shifted
        ? { Demand: demandLine(before), Supply: supplyLine(before, d, top) }
        : ({} as Record<string, { x: number[]; y: number[] }>),
    [before, shifted, d, top],
  );

  const revenue = useMemo<Data[]>(
    () => [
      {
        x: g.price,
        y: g.revenue_after,
        name: "Total revenue",
        mode: "lines",
        line: { color: DEMAND },
      },
      ...(ped
        ? [
            {
              x: [ped.price_before, ped.price_after],
              y: [ped.revenue_before, ped.revenue_after],
              name: "Your price change",
              mode: "lines+markers" as const,
              line: { color: PRICE, width: 3 },
            },
            {
              x: [ped.unit_elastic_price],
              y: [ped.max_revenue],
              name: "Largest revenue (|PED| = 1)",
              mode: "markers" as const,
              marker: { color: INK, size: 9, symbol: "diamond" as const },
            },
          ]
        : []),
    ],
    [g, ped],
  );

  return (
    <>
      <GraphTabs>
        <Graph name="Demand and supply">
          <PlotlyChart
            title="Demand and supply"
            slide={slide}
            data={diagram}
            layout={{
              xaxis: { title: { text: "Quantity (units per period)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Price ($)" }, rangemode: "tozero" },
            }}
          />
        </Graph>
        <Graph name="Total revenue">
          <PlotlyChart
            title="Total revenue along the new demand curve"
            data={revenue}
            layout={{
              xaxis: { title: { text: "Price ($)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Total revenue ($ per period)" }, rangemode: "tozero" },
            }}
          />
        </Graph>
      </GraphTabs>
      <p className="note">
        Grey lines are the curves before the shift, and dots mark each equilibrium. The slide shows
        which way a curve moved: only its start and end are worked out. If you examine another
        price, a green bar shows the shortage or surplus there.
      </p>
    </>
  );
}

function Row({ label, value, how }: { label: string; value: number | string; how: string }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{typeof value === "number" ? formatSig(value) : value}</td>
      <td>{how}</td>
    </tr>
  );
}

export function MarketSummary({ result }: Props) {
  const { before: b, after: a, at_price: at } = result;
  const ped = result.demand_elasticity;
  const yed = result.income_elasticity;
  const pes = result.supply_elasticity;
  return (
    <>
      <IllustrativeNote note={result.illustrative_note} />
      <h3>Equilibrium</h3>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Quantity</span>
              </th>
              <th scope="col">Before</th>
              <th scope="col">After the shifts</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Price P* (exact formula)</th>
              <td data-testid="p-star-before">{formatSig(b.equilibrium_price)}</td>
              <td data-testid="p-star-after">{formatSig(a.equilibrium_price)}</td>
            </tr>
            <tr>
              <th scope="row">Quantity Q* (exact formula)</th>
              <td>{formatSig(b.equilibrium_quantity)}</td>
              <td data-testid="q-star-after">{formatSig(a.equilibrium_quantity)}</td>
            </tr>
            <tr>
              <th scope="row">Consumer surplus (HL, exact area)</th>
              <td>{formatSig(b.consumer_surplus)}</td>
              <td>{formatSig(a.consumer_surplus)}</td>
            </tr>
            <tr>
              <th scope="row">Producer surplus (HL, exact area)</th>
              <td>{formatSig(b.producer_surplus)}</td>
              <td>{formatSig(a.producer_surplus)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>At the examined price</h3>
      <p data-testid="situation">
        At P = {formatSig(at.price)}: Qd = {formatSig(at.quantity_demanded)}, Qs ={" "}
        {formatSig(at.quantity_supplied)}, so the market is in <strong>{at.situation}</strong>
        {at.situation !== "equilibrium" &&
          ` of ${formatSig(Math.abs(at.excess_demand))} units; ${formatSig(at.quantity_traded)} units are traded (the short side)`}
        .
      </p>

      <h3>Elasticities</h3>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Value</th>
              <th scope="col">How it is obtained</th>
            </tr>
          </thead>
          <tbody>
            {ped && (
              <>
                <Row
                  label={`PED, P ${formatSig(ped.price_before)} → ${formatSig(ped.price_after)}`}
                  value={ped.ped_ib}
                  how="IB formula %ΔQd/%ΔP"
                />
                <Row
                  label="PED, the same change in reverse"
                  value={ped.ped_ib_reverse}
                  how="IB formula"
                />
                <Row label="PED, midpoint" value={ped.ped_midpoint} how="extension (not IB)" />
                <Row label="PED band" value={ped.band} how="from |PED| at P₀" />
                <Row
                  label="Total revenue change"
                  value={ped.revenue_change}
                  how={`exact: ${formatSig(ped.revenue_before)} → ${formatSig(ped.revenue_after)}`}
                />
                <Row
                  label="Unit-elastic price a/(2b)"
                  value={ped.unit_elastic_price}
                  how="formula; revenue is largest here"
                />
              </>
            )}
            {yed && (
              <>
                <Row
                  label={`YED, Y ${formatSig(yed.income_before)} → ${formatSig(yed.income_after)}`}
                  value={yed.yed}
                  how="IB formula %ΔQd/%ΔY"
                />
                <Row label="Type of good" value={yed.band} how="from the sign and size of YED" />
              </>
            )}
            {pes && (
              <>
                <Row label="PES" value={pes.pes_ib} how="IB formula %ΔQs/%ΔP" />
                <Row label="PES band" value={pes.band} how="from PES at P₀" />
              </>
            )}
          </tbody>
        </table>
      </div>
      {[result.demand_elasticity_note, result.income_elasticity_note, result.supply_elasticity_note]
        .filter((n): n is string => !!n)
        .map((n) => (
          <p key={n} className="note">
            {n}
          </p>
        ))}
      <p className="note">
        On a straight-line demand curve the IB formula, measured from P₀, gives exactly −bP₀/Q₀, so
        PED changes along the line although its slope does not (HL). Measured backwards it gives a
        different number: the IB formula depends on the direction of the change.
      </p>
      <CsvDownloads response={result} />
    </>
  );
}

export function MarketAssumptions({ result }: Props) {
  return (
    <>
      <EquationsList equations={result.equations} />
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">{result.method_note}</p>
    </>
  );
}

export function MarketValidation({ result }: Props) {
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

/** Memoised: the charts redraw only when the result changes, not on every keystroke. */
export const MarketCharts = memo(MarketChartsView);
