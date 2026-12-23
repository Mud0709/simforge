import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import fixtures from "@/lib/foundations/kit/fixtures.json";
import type { KitId, KitResponse, KitResponses } from "@/lib/foundations/kit/types";
import { SCENES } from ".";
import { sampleAt } from "./HeatingScene";

const RUNS = fixtures as unknown as Record<string, KitResponse>;
const drawn = Object.entries(RUNS).filter(([, r]) => SCENES[r.model.id as KitId]);
const picture = (r: KitResponse) =>
  (SCENES[r.model.id as KitId] as (r: KitResponse) => React.ReactNode)(r);

afterEach(cleanup);

describe("the moving pictures", () => {
  it.each(drawn)("%s: draws finite shapes and a line of text", (_, r) => {
    const { container } = render(<>{picture(r)}</>);
    expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBeTruthy();
    expect(container.querySelector(".stage-note")!.textContent).toMatch(/\.$/);
  });

  it("keeps the block still when the forces balance: there is nothing to play", () => {
    render(<>{picture(RUNS["slope: rests"]!)}</>);
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
    cleanup();
    render(<>{picture(RUNS["slope: default"]!)}</>);
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });
});

describe("the heated sample at a moment", () => {
  const r = RUNS["heating: default"] as KitResponses["physics.foundations.heating"];
  // By hand, 0.5 kg at 1000 W: Q = 21 000 J of warming ice, then 167 000 J of melting.
  it("agrees with Q = mcΔT and Q = mL", () => {
    expect(sampleAt(r, 0)).toEqual({ temperature: -20, shares: [1, 0, 0] });
    expect(sampleAt(r, 10.5).temperature).toBeCloseTo(-10, 9);
    const half = sampleAt(r, 21 + 83.5);
    expect(half.temperature).toBe(0);
    expect(half.shares[1]).toBeCloseTo(0.5, 9);
    // 188 s is all liquid; 1000 × 105 / (0.5 × 4200) = 50 K later.
    expect(sampleAt(r, 188 + 105).temperature).toBeCloseTo(50, 9);
  });
  it("ends where the run ends", () => {
    const end = sampleAt(r, 600);
    expect(end.temperature).toBe(r.result.temperature);
    expect(end.shares[2]).toBeCloseTo(r.result.changed!, 9);
  });
});
