"use client";

import type { Data } from "plotly.js";
import { memo, useMemo } from "react";

import type { FoundationsDecayResponse } from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import { AssumptionsList } from "./AssumptionsList";
import { ChecksTable } from "./ChecksTable";
import { CsvDownloads } from "./CsvDownloads";
import { Graph, GraphTabs } from "./GraphTabs";
import { PlotlyChart } from "./PlotlyChart";

const RUN = "rgba(100, 116, 139, 0.35)";
const EXPECTED = "#2563eb";
const MEAN = "#ea580c";
const BAND = "rgba(37, 99, 235, 0.12)";

type Props = { result: FoundationsDecayResponse };

const ESTIMATE_LABELS: Record<string, string> = {
  first_run: "Read off run 1's graph (N falls to N₀/2)",
  mean: "Read off the mean of all runs",
  log_fit: "Gradient of ln N against t (AHL)",
};

/** One plain sentence on the run, from its own numbers. */
export function decaySentence(r: FoundationsDecayResponse): string {
  const p = r.parameters;
  const d = r.decay;
  const runs = p.runs ?? 1;
  const first = d.estimates.find((e) => e.method === "first_run")?.value;
  const mean =
    runs === 1
      ? `After one half-life the run has ${formatSig(d.mean_at_half_life)} ${d.mean_at_half_life === 1 ? "nucleus" : "nuclei"} left`
      : `After one half-life the ${runs} runs have ${formatSig(d.mean_at_half_life)} nuclei left on average`;
  return (
    `${mean}; exactly half, ${formatSig(d.expected_at_half_life)}, is expected, and no ` +
    `single run is guaranteed to hit it.` +
    (first != null
      ? ` Reading run 1's graph gives a half-life of ${formatSig(first)} against the true ` +
        `${formatSig(p.half_life ?? 0)}.`
      : "")
  );
}

/** The expected curve on a dense grid, so it is drawn as the exponential even with coarse steps. */
function expectedCurve(r: FoundationsDecayResponse): { x: number[]; y: number[] } {
  const n0 = r.parameters.n0 ?? 0;
  const th = r.parameters.half_life ?? 1;
  const end = r.curves.t[r.curves.t.length - 1] ?? 0;
  const x = Array.from({ length: 201 }, (_, i) => (end * i) / 200);
  return { x, y: x.map((t) => n0 * 2 ** (-t / th)) };
}

function DecayChartsView({ result }: Props) {
  const c = result.curves;
  const counts = useMemo<Data[]>(
    () => [
      {
        x: [...c.t, ...[...c.t].reverse()],
        y: [...c.band_high, ...[...c.band_low].reverse()],
        name: "95 % band (each time)",
        mode: "lines",
        fill: "toself",
        fillcolor: BAND,
        line: { width: 0 },
        hoverinfo: "skip",
      },
      ...c.runs.map((run, i): Data => ({
        x: c.t,
        y: run,
        name: i === 0 ? "Random runs" : `Run ${i + 1}`,
        legendgroup: "runs",
        showlegend: i === 0,
        mode: "lines",
        line: { color: RUN, width: 1 },
      })),
      {
        ...expectedCurve(result),
        name: "Expected N₀·2^(−t/T½)",
        mode: "lines",
        line: { color: EXPECTED, width: 3 },
      },
      {
        x: c.t,
        y: c.mean,
        name: "Mean of all runs",
        mode: "lines",
        line: { color: MEAN, width: 2, dash: "dash" },
      },
    ],
    [c, result],
  );
  const activity = useMemo<Data[]>(
    () => [
      {
        x: c.activity_t,
        y: c.activity_first_run,
        name: "Run 1",
        mode: "markers",
        marker: { color: RUN.replace("0.35", "0.9"), size: 5 },
      },
      {
        x: c.activity_t,
        y: c.activity_expected,
        name: "Expected",
        mode: "lines",
        line: { color: EXPECTED, width: 3 },
      },
    ],
    [c],
  );
  return (
    <>
      <GraphTabs>
        <Graph name="Nuclei left">
          <PlotlyChart
            title="Nuclei left against time"
            data={counts}
            layout={{
              xaxis: { title: { text: "Time (time units)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Nuclei left N" }, rangemode: "tozero" },
            }}
          />
        </Graph>
        <Graph name="Activity">
          <PlotlyChart
            title="Activity (mean over each step)"
            data={activity}
            layout={{
              xaxis: { title: { text: "Time (time units)" }, rangemode: "tozero" },
              yaxis: { title: { text: "Decays per time unit" }, rangemode: "tozero" },
            }}
          />
        </Graph>
      </GraphTabs>
      <p className="note" data-testid="decay-sentence">
        {decaySentence(result)}
      </p>
    </>
  );
}

export function DecaySummary({ result }: Props) {
  const d = result.decay;
  const p = result.parameters;
  return (
    <>
      <h3>Half-life from the random data</h3>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">Half-life</th>
              <th scope="col">How it is obtained</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">True value (input)</th>
              <td>{formatSig(p.half_life ?? 0)}</td>
              <td>chosen</td>
            </tr>
            {d.estimates.map((e) => (
              <tr key={e.method}>
                <th scope="row">{ESTIMATE_LABELS[e.method] ?? e.method}</th>
                <td data-testid={`estimate-${e.method}`}>
                  {e.value == null ? "none" : formatSig(e.value)}
                </td>
                <td>{e.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Numbers</h3>
      <div className="table-scroll">
        <table className="data-table">
          <tbody>
            <tr>
              <th scope="row">Decay constant λ = ln 2/T½ (AHL)</th>
              <td>{formatSig(d.decay_constant)} per time unit</td>
            </tr>
            <tr>
              <th scope="row">Chance a nucleus survives one step</th>
              <td>{formatSig(d.survival_per_step)}</td>
            </tr>
            <tr>
              <th scope="row">Left after one half-life: mean of runs / expected</th>
              <td data-testid="mean-at-half-life">
                {formatSig(d.mean_at_half_life)} / {formatSig(d.expected_at_half_life)}
              </td>
            </tr>
            <tr>
              <th scope="row">Left at the end: mean of runs / expected</th>
              <td>
                {formatSig(d.mean_final)} / {formatSig(d.expected_final)}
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

export function DecayAssumptions({ result }: Props) {
  return <AssumptionsList assumptions={result.assumptions} />;
}

export function DecayValidation({ result }: Props) {
  return (
    <>
      <ChecksTable checks={result.checks} />
      <p className="note">
        The statistical checks can fail by chance, together about three times in a million runs,
        even when the code is right; the bookkeeping check cannot. None of them shows that real
        nuclei behave this way: that is the model&apos;s assumption.
      </p>
    </>
  );
}

/** Memoised: the charts redraw only when the result changes, not on every keystroke. */
export const DecayCharts = memo(DecayChartsView);
