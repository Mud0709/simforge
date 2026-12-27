"use client";

import type { Data, Layout } from "plotly.js";
import { memo, useMemo } from "react";

import type { ModelResponse, SolowResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { overlayFor, referenceTraces } from "@/lib/reference/overlay";
import { followTime } from "@/lib/workspace/follow";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { Maths } from "./Maths";
import { PlotlyChart } from "./PlotlyChart";

const BASELINE = "#64748b";
const SCENARIO = "#ea580c";
const REFERENCE = "#2563eb";

type Props = { result: SolowResponse };

/** Fields with a default are optional in the generated request types, but the server
 *  always returns them. Fail loudly rather than guess if one is ever missing. */
function present<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new Error(`Solow response is missing ${name}`);
  return value;
}

/** A horizontal dashed reference line spanning the whole x range. */
function hline(y: number, name: string, years: number[], color: string): Data {
  return {
    x: [years[0] ?? 0, years[years.length - 1] ?? 0],
    y: [y, y],
    name,
    mode: "lines",
    line: { color, dash: "dash", width: 1.5 },
  };
}

const SAME = "Saving stays the same";

/** The lines by what they stand for: the country that changes its saving, and the one that does not. */
function lineNames({ baseline, policy }: SolowResponse) {
  const from = baseline.savings_rate[0]!;
  const to = present(policy.new_savings_rate, "new_savings_rate");
  const year = present(policy.policy_year, "policy_year");
  const change = to > from ? "Saves more" : to < from ? "Saves less" : "Saves the same";
  return { changed: `${change} from year ${year}` };
}

function policyLine(year: number): Partial<Layout> {
  return {
    shapes: [
      {
        type: "line",
        x0: year,
        x1: year,
        yref: "paper",
        y0: 0,
        y1: 1,
        line: { color: SCENARIO, dash: "dot", width: 1 },
      },
    ],
  };
}

/** Capital, consumption and output per worker, over any reference run's paths (faded). */
function SolowChartsView({
  result,
  reference = null,
  previous = null,
}: Props & { reference?: ModelResponse | null; previous?: ModelResponse | null }) {
  const { years, baseline, scenario, policy } = result;
  const { changed } = lineNames(result);
  const overlay = useMemo(
    () => overlayFor(reference, "economy.solow", previous),
    [reference, previous],
  );

  const capital = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.capital),
      { x: years, y: baseline.capital, name: SAME, mode: "lines", line: { color: BASELINE } },
      { x: years, y: scenario.capital, name: changed, mode: "lines", line: { color: SCENARIO } },
      hline(result.baseline_steady_state.capital, "Where it settles, old rate", years, BASELINE),
      hline(result.scenario_steady_state.capital, "Where it settles, new rate", years, SCENARIO),
    ],
    [result, years, baseline, scenario, overlay, changed],
  );
  const consumption = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.consumption),
      {
        x: years,
        y: baseline.consumption,
        name: SAME,
        mode: "lines",
        line: { color: BASELINE },
      },
      {
        x: years,
        y: scenario.consumption,
        name: changed,
        mode: "lines",
        line: { color: SCENARIO },
      },
      hline(result.golden_rule.consumption, "Most it could be in the long run", years, REFERENCE),
    ],
    [result, years, baseline, scenario, overlay, changed],
  );
  const perWorker = useMemo<Data[]>(
    () => [
      ...referenceTraces(overlay.output_per_worker),
      {
        x: years,
        y: baseline.output_per_worker_index,
        name: SAME,
        mode: "lines",
        line: { color: BASELINE },
      },
      {
        x: years,
        y: scenario.output_per_worker_index,
        name: changed,
        mode: "lines",
        line: { color: SCENARIO },
      },
    ],
    [years, baseline, scenario, overlay, changed],
  );

  const shared = policyLine(present(policy.policy_year, "policy_year"));
  const xaxis = { title: { text: "Year" } };
  return (
    <>
      <GraphTabs>
        <Graph name="Consumption">
          <PlotlyChart
            follow={followTime}
            title="Consumption per effective worker over time"
            data={consumption}
            slide={{ [changed]: { x: years, y: baseline.consumption } }}
            layout={{
              ...shared,
              xaxis,
              yaxis: { title: { text: "Consumption per effective worker" } },
            }}
          />
        </Graph>
        <Graph name="Capital">
          <PlotlyChart
            follow={followTime}
            title="Capital per effective worker over time"
            data={capital}
            slide={{ [changed]: { x: years, y: baseline.capital } }}
            layout={{
              ...shared,
              xaxis,
              yaxis: { title: { text: "Capital per effective worker" } },
            }}
          />
        </Graph>
        <Graph name="Output per worker">
          <PlotlyChart
            follow={followTime}
            title="Output per actual worker, index"
            data={perWorker}
            slide={{ [changed]: { x: years, y: baseline.output_per_worker_index } }}
            layout={{
              ...shared,
              xaxis,
              yaxis: {
                title: { text: "Output per worker (year 0 = 100, log scale)" },
                type: "log",
              },
            }}
          />
        </Graph>
      </GraphTabs>
      <p className="note">
        Dotted line: the year saving changes. Capital means machines and buildings. The first two
        graphs are per effective worker, which leaves out growth from technology, so a flat line
        there does not mean poor. Output per worker puts it back (log scale: steady growth is a
        straight line).
      </p>
    </>
  );
}

function goldenRuleSentence(result: SolowResponse): string {
  const alpha = result.golden_rule.savings_rate;
  const s1 = present(result.policy.new_savings_rate, "new_savings_rate");
  const c0 = result.baseline_steady_state.consumption;
  const c1 = result.scenario_steady_state.consumption;
  const change = c1 > c0 ? "raises" : c1 < c0 ? "lowers" : "leaves unchanged";
  const position =
    s1 === alpha
      ? "equal to the golden-rule rate"
      : s1 < alpha
        ? "below the golden-rule rate"
        : "above the golden-rule rate, so the economy saves more than maximises long-run consumption";
  return (
    `The new savings rate ${s1} is ${position} (α = ${alpha}). Moving from s₀ to s₁ ${change} ` +
    "steady-state consumption per effective worker."
  );
}

export function SolowSummary({ result }: Props) {
  const { baseline_steady_state: b, scenario_steady_state: s, golden_rule: gr } = result;
  const { convergence: conv, scenario, policy, horizon_years: h } = result;
  const tc = present(policy.policy_year, "policy_year");
  const rows = [0, tc, tc + 1, h].filter((t, i, all) => t <= h && all.indexOf(t) === i);
  return (
    <>
      <dl className="stats">
        <div>
          <dt>Steady state k*(s₀)</dt>
          <dd data-testid="steady-state-baseline">{formatSig(b.capital)}</dd>
        </div>
        <div>
          <dt>Steady state k*(s₁)</dt>
          <dd data-testid="steady-state-scenario">{formatSig(s.capital)}</dd>
        </div>
        <div>
          <dt>Golden-rule savings rate (= α)</dt>
          <dd data-testid="golden-rule-rate">{gr.savings_rate}</dd>
        </div>
        <div>
          <dt>Steady-state consumption c*: s₀ / s₁ / golden</dt>
          <dd>
            {formatSig(b.consumption, 4)} / {formatSig(s.consumption, 4)} /{" "}
            {formatSig(gr.consumption, 4)}
          </dd>
        </div>
        <div>
          <dt>Convergence factor ρ (per year)</dt>
          <dd>{formatSig(conv.rho)}</dd>
        </div>
        <div>
          <dt>Half-life (linearised, near k*)</dt>
          <dd data-testid="half-life">{formatSig(conv.half_life_years, 4)} years</dd>
        </div>
      </dl>
      <p className="note" data-testid="golden-rule-sentence">
        {goldenRuleSentence(result)}
      </p>
      <h3>Scenario at key years</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Savings rate</th>
              <th scope="col">Capital k</th>
              <th scope="col">Consumption c</th>
              <th scope="col">Growth of Y/L to next year</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const growth = scenario.output_per_worker_growth[t];
              return (
                <tr key={t}>
                  <th scope="row">{t}</th>
                  <td className="num">{scenario.savings_rate[t]}</td>
                  <td className="num">{formatSig(scenario.capital[t]!)}</td>
                  <td className="num">{formatSig(scenario.consumption[t]!)}</td>
                  <td className="num">
                    {growth === undefined ? "—" : `${formatSig(growth * 100, 4)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        Capital-output ratio in the steady state: {formatSig(b.capital_output_ratio, 4)} years (s₀),{" "}
        {formatSig(s.capital_output_ratio, 4)} years (s₁). Capital, output and consumption are per
        effective worker, in model units.
      </p>
      <CsvDownloads response={result} />
    </>
  );
}

export function SolowAssumptions({ result }: Props) {
  return (
    <>
      <AssumptionsList assumptions={result.assumptions} />
      <h3>How it is computed</h3>
      <p className="note">
        <Maths text={result.method_note} />
      </p>
    </>
  );
}

export function SolowValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        These checks describe this run only. The mathematical guarantees (a unique steady state,
        monotone convergence, the golden rule) are proved in SCIENTIFIC_VALIDATION.md and tested
        separately, along with empirical rounding bounds measured on a documented parameter grid.
      </p>
    </>
  );
}

/**
 * Memoised: the charts redraw only when the result changes, not on every keystroke in the
 * form (which re-renders the page but leaves the result object the same).
 */
export const SolowCharts = memo(SolowChartsView);
