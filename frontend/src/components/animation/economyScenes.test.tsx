import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { MultiplierResponse, Nk3Response, SolowResponse } from "@/lib/api/client";
import { MultiplierScene, spendingParts } from "./MultiplierScene";
import { Nk3Scene } from "./Nk3Scene";
import { SolowScene, needed } from "./SolowScene";

const forward = (times = 1) => {
  for (let i = 0; i < times; i++)
    fireEvent.click(screen.getByRole("button", { name: "Step forward" }));
};

/**
 * A one-off demand shock of 1 with a = 1, κ = 0.5, φ_π = φ_x = 0.5, worked by hand from the model:
 * period 1: x = 1, π = 0.5, r = 0.75; period 2: x = −0.75, π = 0.5 − 0.375 = 0.125, r = −0.3125.
 */
const nk3 = {
  metadata: { run_id: "a" },
  periods: [0, 1, 2],
  output_gap: [0, 1, -0.75],
  inflation_gap: [0, 0.5, 0.125],
  rate_gap: [0, 0.75, -0.3125],
} as unknown as Nk3Response;

describe("Nk3Scene", () => {
  it("says and draws each period's own gaps", () => {
    render(<Nk3Scene result={nk3} />);
    const caption = screen.getByTestId("scene-caption");
    expect(caption).toHaveTextContent(
      "Period 0: output is normal, inflation is on target and the interest rate is normal.",
    );
    forward();
    expect(caption).toHaveTextContent(
      "Period 1: output is 1.00% above normal, inflation is 0.50 points above target and the interest rate is 0.75 points above normal.",
    );
    forward();
    expect(caption).toHaveTextContent("Period 2: output is 0.75% below normal");
    expect(screen.getByTestId("bar-rate_gap")).toHaveAttribute("data-value", "-0.3125");
  });
});

/** Government spends 10 more from period 1 and people spend half of any extra income: k = 2. */
const multiplier = {
  metadata: { run_id: "a" },
  periods: [0, 1, 2, 3],
  deviation: [0, 10, 15, 17.5],
  summary: { multiplier: 2 },
} as unknown as MultiplierResponse;

describe("MultiplierScene", () => {
  it("splits output into the change and what is spent again", () => {
    expect(spendingParts(multiplier)).toEqual([
      { total: 0, again: 0, change: 0 },
      { total: 10, again: 0, change: 10 },
      { total: 15, again: 5, change: 10 },
      { total: 17.5, again: 7.5, change: 10 },
    ]);
  });

  it("has no change left over once a one-off shock has passed", () => {
    const oneOff = { deviation: [0, 0.3, 0.15, 0.075], summary: { multiplier: 2 } };
    expect(spendingParts(oneOff as unknown as MultiplierResponse).map((p) => p.change)).toEqual([
      0, 0.3, 0, 0,
    ]);
  });

  it("stacks the two parts and says the total", () => {
    render(<MultiplierScene result={multiplier} />);
    expect(screen.queryByTestId("again")).toBeNull();
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("output is where it started");
    forward(2);
    const height = (id: string) => Number(screen.getByTestId(id).getAttribute("height"));
    expect(height("change") / height("again")).toBeCloseTo(2, 1);
    expect(screen.getByTestId("scene-caption")).toHaveTextContent(
      "Period 2: output is 15 higher than without the change.",
    );
  });
});

describe("MultiplierScene with parts that pull opposite ways", () => {
  it("puts them on their own sides of 0 and marks the total", () => {
    // +8 for good from period 1, then −10 from period 2 on, with half spent again.
    const mixed = { ...multiplier, periods: [0, 1, 2], deviation: [0, 8, -6] };
    render(<MultiplierScene result={mixed as MultiplierResponse} />);
    forward(2); // again = 4, change = −10
    const y = (id: string) => Number(screen.getByTestId(id).getAttribute("y"));
    const height = (id: string) => Number(screen.getByTestId(id).getAttribute("height"));
    expect(y("again") + height("again")).toBeCloseTo(y("change"), 0);
    expect(height("change") / height("again")).toBeCloseTo(2.5, 1);
    expect(screen.getByTestId("total")).toBeInTheDocument();
  });
});

/** α = 0.5 and δ = 0.1 alone: with s = 0.2, capital settles at (s/δ)² = 4. */
const solow = {
  metadata: { run_id: "a" },
  parameters: { capital_share: 0.5, depreciation: 0.1, population_growth: 0, technology_growth: 0 },
  years: [0, 1, 2],
  scenario: {
    capital: [4, 4, 4.2],
    investment: [0.4, 0.6, 0.3 * Math.sqrt(4.2)],
    savings_rate: [0.2, 0.3, 0.3],
  },
  baseline_steady_state: { capital: 4 },
  scenario_steady_state: { capital: 9 },
} as unknown as SolowResponse;

describe("SolowScene", () => {
  it("needs n + g + ng + δ of capital a year", () => {
    const rates = { depreciation: 0.05, population_growth: 0.01, technology_growth: 0.02 };
    expect(needed(rates as SolowResponse["parameters"])).toBeCloseTo(0.0802, 12);
  });

  it("is steady where the lines cross and grows once more is saved", () => {
    render(<SolowScene result={solow} />);
    const caption = screen.getByTestId("scene-caption");
    expect(caption).toHaveTextContent("Year 0: capital per effective worker is 4.00 and steady.");
    expect(screen.queryByTestId("saved-before")).toBeNull();
    forward();
    expect(caption).toHaveTextContent("Year 1: capital per effective worker is 4.00 and growing.");
    expect(screen.getByTestId("saved-before")).toBeInTheDocument();
  });
});
