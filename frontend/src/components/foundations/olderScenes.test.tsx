import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { FoundationsCollisionsResponse, FoundationsGravityResponse } from "@/lib/api/client";
import { CollisionPlaneScene, plane } from "./CollisionPlaneScene";
import { OneBodyFieldMap, TwoBodyFieldScene } from "./FieldScene";
import { MotionLineScene } from "./MotionLineScene";

afterEach(cleanup);

const seek = (value: string) =>
  fireEvent.change(screen.getByRole("slider", { name: "Time" }), { target: { value } });

describe("the trolley", () => {
  // u = 4 m/s, a = -2 m/s²: s = 4t - t², so it is at 3 m at 1 s and 3 s, and back at 0 at 4 s.
  const t = Array.from({ length: 101 }, (_, i) => i / 20);
  const curves = {
    t,
    s: t.map((x) => 4 * x - x * x),
    v: t.map((x) => 4 - 2 * x),
    a: t.map(() => -2),
  };

  it("stands where s says and names v and a", () => {
    const { container } = render(<MotionLineScene curves={curves} />);
    seek("60");
    expect(Number(screen.getByTestId("trolley").dataset.x)).toBeCloseTo(3, 12);
    expect(container.querySelector(".stage-note")!.textContent).toContain(
      "After 3.00 s: displacement 3.00 m, velocity −2.00 m/s",
    );
    expect(container.innerHTML).not.toMatch(/NaN|undefined/);
  });

  it("draws an object that never moves", () => {
    const still = { ...curves, s: t.map(() => 0), v: t.map(() => 0), a: t.map(() => 0) };
    const { container } = render(<MotionLineScene curves={still} />);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
});

/** Body 2 takes the momentum body 1 loses, so its impulse is m₂(v₂ − u₂). */
function collision(u1: number[], v1: number[], u2: number[], v2: number[], m = [1, 1]) {
  const push = v2.map((v, i) => m[1]! * (v - u2[i]!));
  return {
    bodies: [
      { mass: m[0], u: u1, v: v1, impulse: push.map((p) => -p) },
      { mass: m[1], u: u2, v: v2, impulse: push },
    ],
  } as unknown as FoundationsCollisionsResponse;
}

describe("the collision in a plane", () => {
  // Equal masses, one at rest, elastic: they leave at right angles (2, 2) and (2, −2).
  const run = collision([4, 0], [2, 2], [0, 0], [2, -2]);

  it("touches at t = 0 and never overlaps, before or after", () => {
    const { r, possible, bodies } = plane(run);
    const gap = (t: number) => {
      const [p, q] = bodies.map((b) => b.at(t));
      return Math.hypot(p![0] - q![0], p![1] - q![1]);
    };
    expect(possible).toBe(true);
    expect(gap(0)).toBeCloseTo(2 * r, 12);
    for (const t of [-1, -0.5, -0.1, 0.1, 0.5, 1]) expect(gap(t)).toBeGreaterThan(2 * r);
  });

  it("moves each body at its own velocity, with a velocity jump at contact", () => {
    const [one] = plane(run).bodies;
    const [a, b, c] = [one!.at(-1), one!.at(-0.5), one!.at(-1e-12)];
    expect(b[0] - a[0]).toBeCloseTo(2, 9);
    expect(c[1] - a[1]).toBeCloseTo(0, 9);
    expect(one!.at(1)[1] - one!.at(0)[1]).toBeCloseTo(2, 9);
  });

  it("says so when no touch of two discs gives this result", () => {
    // Body 1 carries straight on through body 2, which moves off sideways and backwards.
    const odd = collision([4, 0], [5, 0], [0, 0], [-1, 0]);
    expect(plane(odd).possible).toBe(false);
    render(<CollisionPlaneScene run={odd} />);
    expect(screen.getByTestId("scene").parentElement!.textContent).toContain("pass through");
  });

  it("does not claim a collision when no velocity changed", () => {
    render(<CollisionPlaneScene run={collision([1, 1], [1, 1], [1, 1], [1, 1])} />);
    expect(screen.getByTestId("scene").parentElement!.textContent).toContain("did not collide");
  });

  it("draws bodies that never meet or never move without breaking", () => {
    for (const r of [
      collision([1, 1], [1, 1], [1, 1], [1, 1]),
      collision([0, 0], [0, 0], [0, 0], [0, 0]),
      run,
    ]) {
      const { container } = render(<CollisionPlaneScene run={r} />);
      expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
      cleanup();
    }
  });
});

describe("the gravity field maps", () => {
  const setup = { kind: "field_on_line", m1: 4e24, r1: 6e6, m2: 1e24, r2: 3e6, d: 9e8 };
  const pair = {
    setup,
    line: { null_point: 6e8, null_between_surfaces: true },
  } as unknown as FoundationsGravityResponse;

  it("shows 16 field lines for each body, the equipotentials and where the pulls cancel", () => {
    const { container } = render(<TwoBodyFieldScene run={pair} />);
    expect(screen.getAllByTestId("field-line")).toHaveLength(32);
    expect(screen.getByTestId("equipotentials").getAttribute("d")!.length).toBeGreaterThan(1000);
    expect(container.textContent).toContain("Pulls cancel");
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it("leaves out the lines of a body too small to have a field at this scale", () => {
    // The Sun and the Earth: the pulls cancel 0.17% of the way from the Earth.
    const sun = {
      setup: { ...setup, m1: 1.99e30, r1: 7e8, m2: 5.97e24, r2: 6.4e6, d: 1.5e11 },
      line: { null_point: 1.4974e11, null_between_surfaces: true },
    } as unknown as FoundationsGravityResponse;
    const { container } = render(<TwoBodyFieldScene run={sun} />);
    expect(screen.getAllByTestId("field-line")).toHaveLength(16);
    expect(container.textContent).toContain("cancel so close to body 2");
    expect(container.textContent).not.toContain("Pulls cancelThe");
  });

  it("keeps a far orbit inside the picture, or says that it does not fit", () => {
    const at = (r: number) =>
      ({
        setup: { kind: "circular_orbit", r, radius: 1 },
      }) as unknown as FoundationsGravityResponse;
    expect(render(<OneBodyFieldMap run={at(6.6)} />).container.textContent).toContain("Your orbit");
    cleanup();
    const far = render(<OneBodyFieldMap run={at(400)} />).container;
    expect(far.textContent).toContain("too far out to fit");
  });

  it("spaces a single body's equipotentials by equal steps of −1/r", () => {
    const one = { setup: { kind: "circular_orbit", r: 7e6, radius: 6.4e6 } };
    render(<OneBodyFieldMap run={one as unknown as FoundationsGravityResponse} />);
    const r = screen.getAllByTestId("equipotential").map((c) => Number(c.getAttribute("r")));
    const steps = r.slice(1).map((x, i) => 1 / r[i]! - 1 / x);
    for (const s of steps) expect(s / steps[0]!).toBeCloseTo(1, 1);
    expect(r.slice(1).every((x, i) => x > r[i]!)).toBe(true);
  });
});
