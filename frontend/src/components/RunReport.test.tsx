import { readFileSync } from "node:fs";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { Bench } from "./Bench";
import { PlotlyChart } from "./PlotlyChart";

vi.mock("plotly.js-cartesian-dist-min", () => ({
  default: { react: vi.fn(() => Promise.resolve()), purge: vi.fn(), relayout: vi.fn() },
}));

const run: ModelResponse = JSON.parse(
  readFileSync("public/starting/quant.backtest.run.json", "utf8"),
).response;
const page = (stale: boolean, r = run) => (
  <Bench controls={null} empty="" run={r} stale={stale}>
    <PlotlyChart title="Equity" data={[]} layout={{}} />
  </Bench>
);

describe("the one-page report", () => {
  it("holds the run's settings, numbers, open graph, assumptions and where it came from", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    vi.stubGlobal("scrollTo", vi.fn());
    render(page(false));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "One-page report" }));
    const report = within(screen.getByRole("article"));
    expect(report.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(report.getByText("Sample: momentum prices")).toBeInTheDocument();
    expect(report.getByRole("figure", { name: "Equity" })).toBeInTheDocument();
    expect(report.getByRole("heading", { name: "What the model assumes" })).toBeInTheDocument();
    expect(report.getByText(/simulation, not a measurement/)).toHaveTextContent(
      "/quant/backtest, on 23 December 2026",
    );
    await user.click(screen.getByRole("button", { name: "Print or save as PDF" }));
    expect(print).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Back to the page" }));
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(document.body).not.toHaveClass("reporting");
    vi.unstubAllGlobals();
  });

  it("carries a failed check into the report", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    const { checks } = run as unknown as { checks: { passed: boolean }[] };
    const failed = { ...run, checks: [{ ...checks[0], passed: false }, ...checks.slice(1)] };
    render(page(false, failed as unknown as ModelResponse));
    await userEvent.click(screen.getByRole("button", { name: "One-page report" }));
    const report = within(screen.getByRole("article"));
    expect(report.getByText(/1 check failed/)).toBeInTheDocument();
    expect(
      report.getByText(
        `${checks.length - 1} of the ${checks.length} checks made on this run passed.`,
      ),
    ).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("is not offered while the settings have moved on from the run", () => {
    render(page(true));
    expect(screen.queryByRole("button", { name: "One-page report" })).not.toBeInTheDocument();
  });
});
