import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PendulumScene } from "./PendulumScene";

afterEach(() => vi.unstubAllGlobals());

describe("PendulumScene", () => {
  it("writes the angle of the bob it draws, also while it swings", () => {
    let now = 0;
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const t = Array.from({ length: 101 }, (_, i) => i / 50);
    const theta = t.map((s) => 100 - 90 * s);
    render(<PendulumScene t={t} theta={theta} caption="" />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    const seen = new Set<string>();
    // Every 20 ms: the caption's numbers wait a quarter of a second, the angle may not.
    for (let i = 0; i < 40; i++) {
      now += 20;
      act(() => frames.splice(0).forEach((f) => f()));
      const bob = Math.abs(Number(screen.getByTestId("bob").dataset.angle));
      const label = screen.getByText(/^\d+°$/).textContent!;
      expect(label).toBe(`${Math.round(bob)}°`);
      seen.add(label);
    }
    expect(seen.size).toBeGreaterThan(10);
  });
});
