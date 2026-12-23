import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IntervalScene } from "./IntervalScene";

const track = (method: string, misses: number[]) => ({
  method,
  truth: 2,
  low: Array.from({ length: 100 }, (_, k) => (misses.includes(k) ? 2.1 : 1.5)),
  high: Array.from({ length: 100 }, () => 2.5),
  contains: Array.from({ length: 100 }, (_, k) => !misses.includes(k)),
});

const scene = () =>
  render(
    <IntervalScene
      tracks={[track("classical", [3, 60, 99]), track("HC3", [60])]}
      names={{ classical: "Usual", HC3: "Robust" }}
      start="classical"
      yTitle="slope of the line"
      truth="the true slope"
    />,
  );

const count = () => screen.getByTestId("interval-count").textContent;

describe("IntervalScene", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["performance", "requestAnimationFrame", "cancelAnimationFrame"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lands the intervals in order and counts the misses the run counted", () => {
    scene();
    expect(count()).toContain("0 of 0");
    act(() => vi.advanceTimersByTime(3000));
    const soon = screen.getAllByTestId("interval-hit").length;
    expect(soon).toBeGreaterThan(30);
    expect(soon).toBeLessThan(60);
    expect(screen.getAllByTestId("interval-miss")).toHaveLength(1);
    act(() => vi.advanceTimersByTime(4000));
    expect(count()).toContain("97 of 100 caught the true slope");
    expect(count()).toContain("3 missed");
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });

  it("shows them all at once, and another method on the same samples", () => {
    scene();
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    fireEvent.click(screen.getByRole("button", { name: "Robust" }));
    expect(count()).toContain("99 of 100");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "50" } });
    expect(count()).toContain("50 of 50");
  });

  it("starts with every interval drawn when the person asks for less motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    scene();
    expect(count()).toContain("97 of 100");
    expect(screen.getByRole("button", { name: "Play again" })).toBeDisabled();
  });
});
