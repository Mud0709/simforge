import { readFileSync } from "node:fs";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { BacktestResponse } from "@/lib/api/client";
import { Bench } from "./Bench";

const stored = () =>
  JSON.parse(readFileSync("public/starting/quant.backtest.run.json", "utf8"))
    .response as BacktestResponse;

/** The stored run again, as if the cost had been 25 bps and the return 1.1. */
function costlier(): BacktestResponse {
  const r = stored();
  r.metadata.run_id = "second";
  r.settings.cost_bps = 25;
  r.strategy.total_return = 1.1;
  return r;
}

const page = (run: BacktestResponse | null, stale: boolean) => (
  <Bench
    run={run}
    stale={stale}
    empty="Nothing yet"
    action={<button type="button">Run it</button>}
    controls={
      <label>
        Cost
        <input name="cost" />
      </label>
    }
  >
    {run && <p>The graphs</p>}
  </Bench>
);

describe("Bench", () => {
  it("shows a starting run with its key numbers and asks for a change", () => {
    render(page(stored(), false));
    expect(screen.getByRole("region", { name: "Key numbers" })).toHaveTextContent(
      "The rule's total return",
    );
    expect(screen.getByTestId("change-sentence")).toHaveTextContent("Now change one setting");
    expect(screen.queryByRole("group", { name: "Guess first" })).not.toBeInTheDocument();
  });

  it("names the changed setting after a rerun, and marks the guess", async () => {
    const user = userEvent.setup();
    const view = render(page(stored(), false));
    view.rerender(page(stored(), true));
    const guess = screen.getByRole("group", { name: "Guess first" });
    expect(guess).toHaveTextContent("which way will the rule's total return go?");
    await user.click(screen.getByRole("button", { name: "Down" }));
    expect(screen.getByRole("button", { name: "Down" })).toHaveAttribute("aria-pressed", "true");

    view.rerender(page(costlier(), false));
    expect(screen.getByTestId("guess-result")).toHaveTextContent("would go down, and it did.");
    expect(screen.getByTestId("change-sentence")).toHaveTextContent(
      "You changed the cost from 10 bps to 25 bps. The rule's total return went down",
    );
  });

  it("never needs a guess", () => {
    const view = render(page(stored(), true));
    expect(screen.getByRole("button", { name: "Run it" })).toBeEnabled();
    view.rerender(page(costlier(), false));
    expect(screen.queryByTestId("guess-result")).not.toBeInTheDocument();
    expect(screen.getByTestId("change-sentence")).toBeInTheDocument();
  });

  it("asks for no guess when the next run can't be compared with this one", () => {
    const bench = (comparable: boolean) => (
      <Bench run={stored()} stale comparable={comparable} empty="" controls={null}>
        <p>The graphs</p>
      </Bench>
    );
    const view = render(bench(true));
    expect(screen.getByRole("group", { name: "Guess first" })).toBeInTheDocument();
    view.rerender(bench(false));
    expect(screen.queryByRole("group", { name: "Guess first" })).not.toBeInTheDocument();
  });
});
