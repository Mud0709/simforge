import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProfileResponse } from "@/lib/api/client";
import { QuantCharts } from "./QuantResults";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, layout }: { title: string; layout?: { xaxis?: { type?: string } } }) => (
    <div role="img" aria-label={title} data-xaxis={layout?.xaxis?.type ?? "guessed"} />
  ),
}));

/** Only what the charts read. */
function profile(names: string[], text: boolean): ProfileResponse {
  return {
    columns: names.map((name, index) => ({
      index,
      name,
      type: text ? "categorical" : "numeric",
      missing_percent: 0,
      invalid_percent: 0,
      numeric: text ? null : { histogram: { edges: [0, 1, 2], counts: [3, 4] } },
      categorical: text
        ? { top: [{ value: "$1,100.13", count: 1 }], other_count: 18, distinct: 19 }
        : null,
      date: null,
    })),
  } as unknown as ProfileResponse;
}

const axis = (name: RegExp) => screen.getByRole("img", { name }).getAttribute("data-xaxis");

describe("QuantCharts", () => {
  it("places text values and column names as categories, never as numbers", () => {
    render(<QuantCharts result={profile(["price"], true)} />);
    expect(axis(/^Distribution of price/)).toBe("category");
    fireEvent.click(screen.getByRole("tab", { name: "Missing values" }));
    expect(axis(/^Missing and invalid/)).toBe("category");
  });

  it("keeps a number line for a numeric column", () => {
    render(<QuantCharts result={profile(["2019", "2020"], false)} />);
    expect(axis(/^Distribution of 2019/)).toBe("guessed");
    fireEvent.click(screen.getByRole("tab", { name: "Missing values" }));
    expect(axis(/^Missing and invalid/)).toBe("category");
  });
});
