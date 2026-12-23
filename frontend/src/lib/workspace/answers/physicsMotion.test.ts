import { describe, expect, it } from "vitest";

import type { ModelId, ResponseOf } from "@/lib/api/models";
import { physicsMotion } from "./physicsMotion";

/** The answer to a hand-made response, checked for the rules every answer keeps. */
function say<K extends ModelId>(id: K, r: unknown): string | null {
  const text = physicsMotion[id]!(r as ResponseOf[K] & never);
  if (text !== null) {
    expect(text).not.toMatch(/^(Yes|No|Not yet)\b/);
    expect(text).not.toMatch(/NaN|undefined|null|Infinity/);
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(60);
    expect(text.match(/[.?](\s|$)/g)!.length).toBeLessThanOrEqual(3);
  }
  return text;
}

const G = 10;

describe("how much air shortens a throw", () => {
  const thrown = (range: number, free: number, p: object = {}, top = [5, 5]) =>
    say("physics.projectile.quadratic_drag", {
      parameters: { launch_angle_deg: 45, launch_height: 0, drag_constant: 0.01, ...p },
      numerical: { range, max_height: top[0] },
      vacuum: { range: free, max_height: top[1] },
    });

  it("gives the share lost and both distances", () => {
    // 1 - 30/40 = 25%.
    expect(thrown(30, 40)).toMatch(/^Air shortened this throw by 25%: it landed 30 m.*of 40 m\./);
    expect(thrown(30, 40)).toContain("fast throws lose the most");
    expect(thrown(1, 1000)).toContain("by more than 99%");
  });
  it("does not rank fast throws from a height, where a slow one can lose the larger share", () => {
    expect(thrown(30, 40, { launch_height: 10 })).not.toContain("fast throws");
  });
  it("says so when air took nothing, or almost nothing", () => {
    expect(thrown(40, 40, { drag_constant: 0 })).toMatch(/^Air didn't shorten.*constant is 0/);
    expect(thrown(39.9, 40)).toMatch(/^Air barely shortened/);
    expect(thrown(41, 40)).toBeNull();
  });
  it("compares heights for a throw straight up", () => {
    const up = { launch_angle_deg: 90 };
    expect(thrown(0, 0, up, [17, 20])).toMatch(/lower, not shorter.*17 m instead of 20 m/);
    expect(thrown(0, 0, up, [20, 20.001])).toMatch(/^Air barely changed/);
    expect(thrown(0, 0, { ...up, drag_constant: 0 }, [20, 20])).toMatch(/^Air didn't slow/);
  });
});

describe("the best angle", () => {
  /** Textbook optimum with no air: tan θ = v/√(v² + 2gh), R = v√(v² + 2gh)/g. */
  const noAir = (v: number, h: number) => {
    const root = Math.sqrt(v * v + 2 * G * h);
    return { angle: (Math.atan2(v, root) * 180) / Math.PI, range: (v * root) / G };
  };
  const sweep = (v: number, h: number, drag: number, best?: [number, number], peaks = true) => {
    const free = noAir(v, h);
    return say("physics.projectile.quadratic_angle_sweep", {
      parameters: { launch_height: h, drag_constant: drag, initial_speed: v },
      best_angle_deg: best?.[0] ?? free.angle,
      best_range: best?.[1] ?? free.range,
      vacuum_best_angle_deg: free.angle,
      vacuum_best_range: free.range,
      checks: [{ id: "interior_peaks", passed: peaks }],
    });
  };

  it("is 45° from the ground with no air, and lower from a height", () => {
    expect(sweep(20, 0, 0)).toMatch(/^About 45° throws furthest here, reaching 40 m\. A flatter/);
    // √(400 + 200) = 24.49: atan(20/24.49) = 39.2°, 20 × 24.49 / 10 = 49 m.
    expect(sweep(20, 10, 0)).toMatch(/^About 39\.2° .*49 m\. From the ground.*Starting 10 m up/);
  });
  it("gives a reason only for the side the angle moved to", () => {
    expect(sweep(20, 0, 0.01, [42, 31])).toMatch(/With no air it would be 45°.*flatter throw wins/);
    expect(sweep(1, 100, 0.01, [1.5, 3.8])).toMatch(/would be 1\.3°.*steeper throw/);
    expect(sweep(20, 0, 1e-9, [44.99, 39.999])).toContain("the same with no air");
    expect(sweep(20, 0, 0.001, [44.98, 39])).toContain("about the same with no air, where");
  });
  it("handles an almost level best throw", () => {
    expect(sweep(0.001, 10, 0)).toMatch(/^Throwing it almost level.*same time at any angle/);
    expect(sweep(20, 1000, 1, [0, 2])).toMatch(/almost level.*With no air the best angle would be/);
  });
  it("says nothing when the search may have found the wrong peak", () => {
    expect(sweep(20, 0, 0.01, [42, 31], false)).toBeNull();
  });
  it("reads the linear drag field on the other page", () => {
    const text = say("physics.projectile.angle_sweep", {
      parameters: { launch_height: 0, drag_coefficient: 0.1 },
      best_angle_deg: 42.5,
      best_range: 34,
      vacuum_best_angle_deg: 45,
      vacuum_best_range: 40,
      checks: [],
    });
    expect(text).toContain("flatter throw wins");
  });
});

describe("what a smaller step does", () => {
  type M = [method: string, order: number | null, reason?: string, unstable?: boolean];
  const study = (...ms: M[]) =>
    say("physics.projectile.integrators", {
      fit_rule: { min_points: 3 },
      results: ms.map(([method, order, reason = null, unstable]) => ({
        method,
        position_fit: order === null ? null : { order },
        runs: [{ exclusion_reason: reason, stability: unstable ? "unstable" : "stable" }],
      })),
    });
  const ROUNDED = "error below round-off floor";

  it("turns each order into a factor of 2^order, best first", () => {
    // 2^1 = 2, 2^4 = 16, 2^2 = 4.
    expect(study(["euler", 1], ["rk4", 4], ["verlet", 2])).toMatch(
      /^A smaller step helps RK4 the most.*16 times.*Verlet's about 4 times.*Euler's about 2 times.*four times\.$/,
    );
    expect(study(["euler", 1])).toMatch(/^A smaller step helps: halving.*about 2 times smaller\.$/);
  });
  it("says why a method has no rate", () => {
    expect(study(["euler", 1], ["rk4", null, ROUNDED], ["verlet", 2])).toMatch(
      /helps Verlet the most.*RK4's error gets so small/,
    );
    expect(study(["rk4", null, ROUNDED])).toMatch(/^This run can't say.*rounding hides it/);
    expect(study(["euler", null, "unstable", true])).toMatch(/can't say.*out of control/);
    expect(study(["euler", null, "not asymptotic"])).toMatch(/can't say.*at least 3 short/);
  });
});

describe("which methods keep the energy right", () => {
  /** One spring run per method from its energy law: a factor per step, or a fixed band. */
  const run = (theta: number, periods: number, methods: string[]) => {
    const n = Math.ceil((2 * Math.PI * periods) / theta);
    return say("physics.oscillator.integrators", {
      periods,
      energy: methods.map((method) => {
        const [z, blown] = [theta ** 2, theta >= 2];
        const factor = { euler: 1 + z, rk4: 1 - z ** 3 / 72 + z ** 4 / 576 }[method];
        const band = { symplectic_euler: theta / (2 - theta), velocity_verlet: z / (4 - z) }[
          method
        ];
        const ratio = factor ? factor ** n : 1;
        const diverged = factor ? ratio > 1e200 : blown;
        return {
          method,
          theta,
          diverged,
          final_energy_ratio: diverged ? null : ratio,
          max_relative_energy_error: factor ? Math.abs(ratio - 1) : band,
        };
      }),
    });
  };
  const ALL = ["euler", "rk4", "symplectic_euler", "velocity_verlet"];

  it("names the two that hold the energy in a band", () => {
    // θ = 0.25: bands 0.25/1.75 = 14% and 0.0625/3.9375 = 1.6%. RK4 loses
    // 1 − (1 − 3.391e-6 + 2.6e-8)^5027 = 1.7%.
    expect(run(0.25, 200, ALL)).toMatch(
      /^Velocity Verlet and symplectic Euler let the energy swing.*off by up to 1\.6% and up to 14% over 200 swings.*RK4 lost 1\.7% of its energy and will keep.*Euler adds.*more than 1000 times/,
    );
  });
  it("says when RK4 was closer, though it never gets the energy back", () => {
    expect(run(0.05, 1, ALL)).toMatch(
      /over one swing.*RK4 ended closer.*loses a little every swing/,
    );
    expect(run(0.1, 10, ["rk4"])).toMatch(
      /^RK4 lost less than 0\.01% of its energy over 10 swings/,
    );
  });
  it("says nobody did when the steps are too long", () => {
    // 2π/2.5 = 2.5 steps per swing.
    expect(run(2.5, 200, ALL)).toMatch(
      /^With only about 2\.5 steps per swing, the energy blew up for/,
    );
    expect(run(3, 200, ["rk4"])).toMatch(/RK4 ended with more than 1000 times/);
    expect(run(1, 1000, ["rk4"])).toContain("lost almost all");
  });
  it("describes Euler on its own", () => {
    // (1 + 0.01)^63 = 1.87.
    expect(run(0.1, 1, ["euler"])).toMatch(/^Euler adds energy.*87% too much/);
    // (1 + 0.0225)^42 = 2.546.
    expect(run(0.15, 1, ["euler"])).toContain("2.5 times its starting energy");
  });
  it("gives the measured error and never says a method kept the energy", () => {
    for (let theta = 0.02; theta < 3.2; theta += 0.07)
      for (const periods of [1, 10, 200]) {
        const text = run(theta, periods, ALL)!;
        expect(text).not.toMatch(/\bkept\b/);
        // The band is proved only while θ < 2.
        expect(text.includes("without drifting away"), text).toBe(theta < 2);
        expect(text.includes("blew up"), text).toBe(theta >= 2);
      }
  });
});

describe("which method keeps the planet in its orbit", () => {
  /** An ellipse with p = 1 and eccentricity e, its size scaled and its axis turned. */
  const path = (e: number, scale = 1, turn = 0) => {
    const at = Array.from({ length: 90 }, (_, i) => (2 * Math.PI * i) / 90);
    const r = at.map((a) => scale / (1 + e * Math.cos(a - turn)));
    return { x: r.map((v, i) => v * Math.cos(at[i]!)), y: r.map((v, i) => v * Math.sin(at[i]!)) };
  };
  type Run = { method: string; steps?: number; stop?: string; energy?: number; path?: object };
  const orbit = (e: number, runs: Run[], m2 = 1e-6) =>
    say("physics.orbits.integrators", {
      // Closest approach on the x axis: r = 1/(1+e), v = 1 + e (μ = h = 1).
      ...{ m1: 1, m2, x0: 1 / (1 + e), y0: 0, vx0: 0, vy0: 1 + e },
      orbit: { mu: 1, h: 1, e },
      steps_per_orbit: [...new Set(runs.map((r) => r.steps ?? 100))],
      runs: runs.map((r) => ({
        method: r.method,
        steps_per_orbit: r.steps ?? 100,
        stop_reason: r.stop ?? null,
        max_abs_energy_error: Math.abs(r.energy ?? 0),
        energy_envelope: { hi: [0, r.energy ?? 0] },
        last_orbit_path: r.path ?? path(e),
      })),
    });

  it("measures how far the last orbit is from the exact ellipse", () => {
    const text = orbit(0.3, [
      { method: "euler", energy: 0.4, path: path(0.3, 1.5) },
      { method: "rk4" },
      { method: "velocity_verlet", path: path(0.3, 1.02) },
    ]);
    expect(text).toMatch(
      /^RK4 came closest to keeping the planet.*less than 0\.01% off.*Velocity Verlet was up to 2% off\./,
    );
    expect(text).toMatch(/Euler was up to 50% off: .*drifts outwards/);
  });
  it("tells a turned ellipse from a lost one", () => {
    const turned = { method: "velocity_verlet", path: path(0.7, 1, 0.3), energy: 0.01 };
    expect(orbit(0.7, [{ method: "rk4" }, turned])).toContain(
      "the whole orbit slowly turned round",
    );
    expect(orbit(0.7, [{ method: "rk4" }, { ...turned, stop: "escape" }])).toContain(
      "Velocity Verlet lost it",
    );
  });
  it("says what a coarser step cost", () => {
    const text = orbit(0, [
      { method: "rk4", steps: 1000 },
      { method: "rk4", steps: 10, stop: "escape" },
    ]);
    expect(text).toMatch(
      /1,000 steps.*RK4 was less than 0\.01% off.*With only 10 steps, RK4 lost it\.$/,
    );
  });
  it("handles runs where every method lost it, and two stars", () => {
    expect(orbit(0, [{ method: "euler", stop: "escape" }])).toMatch(
      /^Euler lost the planet before the end/,
    );
    expect(orbit(0, [{ method: "rk4", stop: "close_encounter" }])).toMatch(
      /lost the planet.*Try more steps/,
    );
    expect(orbit(0, [{ method: "rk4", stop: "escape" }], 1)).toContain("the second body");
  });
});
