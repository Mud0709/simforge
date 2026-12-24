import { readFileSync } from "node:fs";

import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuantDataProvider } from "@/lib/quant/dataset";
import { BacktestLab } from "./BacktestLab";
import { Nk3SchoolsPanel } from "./Nk3SchoolsPanel";
import { useStartingRun } from "./useStartingRun";

vi.unmock("@/lib/starting/starting");
vi.mock("./PlotlyChart", () => ({ PlotlyChart: ({ title }: { title: string }) => <p>{title}</p> }));

/** The site's own files, as the browser gets them. Anything else would be a call to the server. */
const fromPublic = vi.fn(async (url: string) => {
  if (!url.startsWith("/starting/")) throw new Error(`Unexpected request: ${url}`);
  return new Response(readFileSync(`public${url}`, "utf8"));
});

beforeEach(() => vi.stubGlobal("fetch", fromPublic));
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("a page's starting run", () => {
  it("fills a Quant page with its sample and its run, without asking the server", async () => {
    render(
      <QuantDataProvider>
        <BacktestLab />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("backtest-dataset")).toHaveTextContent("momentum prices");
    expect(await screen.findByTestId("backtest-result")).toBeInTheDocument();
    // The form holds the settings the stored run was made with, so nothing is out of date.
    expect(screen.getByLabelText(/^Price column/)).toHaveValue("price");
    expect(screen.queryByText(/have changed since this run/)).not.toBeInTheDocument();
  });

  it("never replaces a run someone made first", async () => {
    let shown: unknown = "theirs";
    const set = vi.fn((next: unknown) => {
      shown = typeof next === "function" ? (next as (v: unknown) => unknown)(shown) : next;
    });
    renderHook(() => useStartingRun("physics.projectile", "key", set as never));
    await waitFor(() => expect(set).toHaveBeenCalled());
    expect(shown).toBe("theirs");
  });

  it("is marked as old when the form was edited before the page had finished loading", async () => {
    let arrive = () => {};
    const library = new Promise<void>((r) => (arrive = r)).then(
      () =>
        new Response(
          JSON.stringify([
            { id: "demand.one_off", name: "Demand shock", kind: "demand", profile: "one_off" },
          ]),
          { headers: { "content-type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", (url: string) =>
      url.startsWith("/starting/") ? fromPublic(url) : library,
    );
    render(<Nk3SchoolsPanel />);
    fireEvent.change(screen.getByLabelText(/^Horizon/), { target: { value: "20" } });
    arrive();
    expect(await screen.findByText(/^For the previous settings/)).toBeInTheDocument();
  });

  it("stays out of the way of a saved run being reopened", async () => {
    window.history.replaceState({}, "", "/?run=abc");
    const set = vi.fn();
    renderHook(() => useStartingRun("physics.projectile", "key", set));
    await new Promise((r) => setTimeout(r, 20));
    expect(set).not.toHaveBeenCalled();
  });
});
