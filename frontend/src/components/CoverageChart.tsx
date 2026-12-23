"use client";

import type { Data } from "plotly.js";
import { useMemo } from "react";

import { INK } from "@/lib/charts/ink";
import { PlotlyChart } from "./PlotlyChart";

interface CoverageRow {
  name: string;
  /** Observed share of intervals that contained the truth, 0 to 1. */
  coverage: number;
  /** Where a correct method lands by chance, if the model gives it. */
  low?: number | null;
  high?: number | null;
}

/**
 * Observed coverage of each interval against the share it promises: a dot on its grey band kept
 * its promise as well as chance allows, a dot far to the left did not.
 */
export function CoverageChart({ rows, promised }: { rows: CoverageRow[]; promised: number }) {
  const data = useMemo<Data[]>(() => {
    // Plotly draws the first category at the bottom, so reverse to match the table.
    const shown = [...rows].reverse();
    const bands = shown.flatMap((r, y) =>
      r.low == null || r.high == null ? [] : [{ y, low: r.low, high: r.high }],
    );
    const names = shown.map((r) => r.name);
    return [
      ...bands.map((r, i): Data => ({
        x: [100 * r.low, 100 * r.high],
        y: [r.y, r.y],
        name: "Range chance allows",
        legendgroup: "band",
        showlegend: i === 0,
        mode: "lines",
        line: { color: "rgba(100, 116, 139, 0.35)", width: 16 },
        hovertemplate: "%{x:.1f}%<extra></extra>",
      })),
      {
        // From just below the first row to just above the last (rows sit at 0, 1, 2, ...).
        x: [100 * promised, 100 * promised],
        y: [-0.5, names.length - 0.5],
        name: `Promised (${100 * promised}%)`,
        mode: "lines",
        line: { color: INK, width: 1.5, dash: "dash" },
        hoverinfo: "skip",
      },
      {
        x: shown.map((r) => 100 * r.coverage),
        y: names.map((_, i) => i),
        text: names,
        name: "Observed in the simulation",
        mode: "markers",
        marker: { color: "#ea580c", size: 12 },
        hovertemplate: "%{text}: %{x:.1f}%<extra></extra>",
      },
    ];
  }, [rows, promised]);
  return (
    <PlotlyChart
      title="How often each interval contained the truth"
      data={data}
      layout={{
        xaxis: { title: { text: "Intervals that contained the truth (%)" } },
        yaxis: {
          automargin: true,
          range: [-0.6, rows.length - 0.4],
          tickvals: rows.map((_, i) => i),
          ticktext: rows.map((r) => r.name).reverse(),
        },
      }}
    />
  );
}
