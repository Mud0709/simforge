import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import fixtures from "@/lib/foundations/kit/fixtures.json";
import type { KitId, KitResponse, KitResponses } from "@/lib/foundations/kit/types";
import { SCENES } from ".";
import { linesOf } from "./ChargesScene";
import { positions } from "./DopplerScene";
import { sampleAt } from "./HeatingScene";
import { squares, turned } from "./LeastSquaresScene";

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

describe("the waves in the Doppler picture", () => {
  const names = ["doppler: default", "doppler: away", "doppler: listener", "doppler: fast"];
  const sound = (name: string) => RUNS[name] as KitResponses["physics.foundations.doppler"];

  it.each(names)("%s: the count is the number of waves that cross the listener", (name) => {
    const { sourceAt, earAt } = positions(sound(name).parameters);
    // How far wave k is past the listener after n periods: it spreads one wavelength a period.
    const past = (k: number, n: number) => n - k - Math.abs(earAt(n) - sourceAt(k));
    let crossed = 0;
    for (let k = -200; k <= 10; k++) if (past(k, 0) < -1e-9 && past(k, 10) > -1e-9) crossed++;
    const { container } = render(<>{picture(sound(name))}</>);
    fireEvent.change(screen.getByRole("slider", { name: "Time" }), { target: { value: "500" } });
    expect(container.querySelector(".stage-note")!.textContent).toContain(`has met ${crossed}.`);
  });

  it.each(names)("%s: waves are drawn at the listener from the start", (name) => {
    const { container } = render(<>{picture(sound(name))}</>);
    const ear = Number(container.querySelector('circle[fill="#9333ea"]')!.getAttribute("cx"));
    const edges = [...container.querySelectorAll('[data-testid="wavefronts"] circle')].map(
      (c) => Number(c.getAttribute("cx")) + Number(c.getAttribute("r")),
    );
    // The first wave to be met is at the listener when the picture starts.
    expect(Math.min(...edges.map((x) => Math.abs(x - ear)))).toBeLessThan(0.1);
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

describe("the line that turns to fit the points", () => {
  const r = RUNS["correlation: default"] as KitResponses["quant.foundations.regression"];
  it("starts flat, passes the best fit and stops on it", () => {
    expect(turned(0)).toBe(0);
    expect(turned(0.6)).toBeCloseTo(1.6, 12);
    expect(turned(1)).toBeCloseTo(1, 12);
  });
  it("has the smallest total of squares at the best fit", () => {
    // Syy − Sxy²/Sxx = 830 − 151²/42, and Syy when the line is flat.
    expect(squares(r, r.result.y_on_x.gradient)).toBeCloseTo(830 - 151 ** 2 / 42, 9);
    expect(squares(r, 0)).toBeCloseTo(830, 9);
  });
});

describe("the tries piling up", () => {
  it("ends with every try in a bar", () => {
    const { container } = render(<>{picture(RUNS["distributions: default"]!)}</>);
    fireEvent.change(screen.getByRole("slider", { name: "Time" }), { target: { value: "999" } });
    expect(container.querySelector(".stage-note")!.textContent).toMatch(/^1,000 tries so far/);
  });
});

describe("the picture of two charges", () => {
  const arrow = (name: string) => {
    const { container } = render(<>{picture(RUNS[name]!)}</>);
    return container.querySelector('[data-testid="field-at-point"]');
  };

  it("draws an arrow at P, but none where there is no field", () => {
    expect(arrow("charges: default")).toBeTruthy();
    cleanup();
    expect(arrow("charges: at the zero")).toBeNull();
  });

  it("draws lines in proportion to like charges, and one set between unlike ones", () => {
    expect(linesOf([4, 1])).toEqual([16, 4]);
    expect(linesOf([-2, -4])).toEqual([8, 16]);
    expect(linesOf([4, -1])).toEqual([16, 0]);
    expect(linesOf([1, -4])).toEqual([0, 16]);
  });
});

describe("the forces between the plates", () => {
  /** Which way an arrow points at the end of the flight: +1 is up on the page. */
  const up = (name: string, force: string) => {
    const { container } = render(<>{picture(RUNS[name]!)}</>);
    const line = container.querySelector(`[data-testid="${force}"]`)!;
    const dy = Number(line.getAttribute("data-dy"));
    cleanup();
    return -Math.sign(dy);
  };

  // By hand: the top plate is positive and the electron negative; F = qv × B.
  it.each([
    ["deflection: default", "electric", 1],
    ["deflection: down", "electric", -1],
    ["deflection: proton", "electric", -1],
    ["deflection: straight", "magnetic", -1],
    ["deflection: out of the page", "magnetic", 1],
  ])("%s: the %s force", (name, force, sign) => expect(up(name, force)).toBe(sign));
});
