import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { explain } from "./explain";
import { hasOwnBefore } from "./readings";

/**
 * A Solow economy worked out here from its definition, k' = (s k^α + (1 − δ) k) / ((1+n)(1+g)),
 * so the story is checked against paths the app did not produce.
 */
function solow(s0: number, s1: number, o: { alpha?: number; start?: number; years?: number } = {}) {
  const { alpha = 0.3, start = 0.5, years = 100 } = o;
  const [n, g, delta, year] = [0.01, 0.02, 0.05, 20];
  const grow = (1 + n) * (1 + g);
  const settle = (s: number) => (s / (grow - 1 + delta)) ** (1 / (1 - alpha));
  const path = (rate: (t: number) => number) => {
    let k = start * settle(s0);
    return Array.from({ length: years + 1 }, (_, t) => {
      const c = (1 - rate(t)) * k ** alpha;
      k = (rate(t) * k ** alpha + (1 - delta) * k) / grow;
      return c;
    });
  };
  const end = (s: number) => ({ consumption: (1 - s) * settle(s) ** alpha });
  return {
    model: { id: "economy.solow" },
    years: Array.from({ length: years + 1 }, (_, t) => t),
    policy: { policy_year: year, new_savings_rate: s1 },
    baseline: { consumption: path(() => s0), savings_rate: [s0] },
    scenario: { consumption: path((t) => (t < year ? s0 : s1)) },
    baseline_steady_state: end(s0),
    scenario_steady_state: end(s1),
  } as unknown as ModelResponse & Record<"baseline" | "scenario", { consumption: number[] }>;
}

describe("the Solow story", () => {
  it("answers the page's question for each kind of change", () => {
    const say = (...a: Parameters<typeof solow>) => explain(null, solow(...a));
    expect(say(0.2, 0.3)).toMatch(
      /^Saving more lets people consume more in the end.*pull ahead in year 42/,
    );
    expect(say(0.2, 0.5)).toMatch(
      /^Saving more made the country produce more, but people consume less: 7\.7% less in year 100.*never catch up/,
    );
    expect(say(0.2, 0.3, { years: 30 })).toMatch(/^Saving more hasn't.*yet\. In year 30/);
    expect(say(0.2, 0.1)).toMatch(/only for a while.*from year \d+ they consume less/);
    expect(say(0.2, 0.1, { years: 22 })).toMatch(/so far/);
    expect(say(0.6, 0.4)).toMatch(
      /^Saving less lets people consume more, now and later, although the country produces less/,
    );
    expect(say(0.2, 0.2)).toContain("both lines are the same");
  });

  it("is true of the paths, across savings rates, capital shares and starting points", () => {
    let told = 0;
    for (const alpha of [0.2, 0.3, 0.45])
      for (const start of [0.3, 1, 2])
        for (let s0 = 0.05; s0 < 0.9; s0 += 0.07)
          for (let s1 = 0.06; s1 < 0.9; s1 += 0.07) {
            const r = solow(s0, s1, { alpha, start });
            // A thousand years stands in for "later" and "never".
            const long = solow(s0, s1, { alpha, start, years: 1000 });
            const gap = (x: typeof r) =>
              x.scenario.consumption.map((c, t) => c - x.baseline.consumption[t]!);
            const [g, later] = [gap(r), gap(long).slice(21)];
            const text = explain(null, r);
            const at = `α ${alpha} start ${start} s ${s0}→${s1}: ${text}`;
            if (!text) continue;
            told++;
            const ahead = /ahead in year (\d+)/.exec(text);
            const behind = /from year (\d+) they consume less/.exec(text);
            if (ahead) {
              expect(g[20], at).toBeLessThan(0);
              expect(g[Number(ahead[1]) - 1]!, at).toBeLessThanOrEqual(0);
              expect(Math.min(...g.slice(Number(ahead[1]))), at).toBeGreaterThan(0);
            }
            if (/never/.test(text)) expect(Math.max(...later.slice(0, 400)), at).toBeLessThan(0);
            if (/hasn't made/.test(text)) expect(Math.max(...later), at).toBeGreaterThan(0);
            if (/so far/.test(text)) expect(Math.min(...later), at).toBeLessThan(0);
            if (/now and later/.test(text))
              expect(Math.min(...later.slice(0, 400)), at).toBeGreaterThan(0);
            if (behind) {
              expect(g[20], at).toBeGreaterThan(0);
              expect(Math.max(...g.slice(Number(behind[1]))), at).toBeLessThan(0);
            }
          }
    expect(told).toBeGreaterThan(1200);
  });
});

/**
 * A Monte Carlo run reduced to what the sentences read. The exact band of one AR(1) shock is
 * 1.645 σ sqrt(Σ ρ^2j) to period t, written out here.
 */
function futures(
  o: Partial<Record<"sigma" | "rho" | "seed" | "n" | "horizon" | "a", number>> = {},
) {
  const { sigma = 1, rho = 0.8, seed = 1, n = 2000, horizon = 40, a = 1 } = o;
  let sum = 0;
  const top = Array.from({ length: horizon }, (_, j) => {
    sum += rho ** (2 * j);
    return 1.645 * a * sigma * Math.sqrt(sum);
  });
  const luck = 1 + (seed - 1) * (n < 100 ? 0.3 : 0.02);
  const times = (f: number) => top.map((v) => v * f);
  return {
    model: { id: "economy.nk3.monte_carlo" },
    parameters: { a },
    shocks: [{ kind: "demand", persistence: rho, sigma }],
    horizon,
    n_paths: n,
    seed,
    series: {
      output_gap: {
        exact_upper_90: top,
        exact_lower_90: times(-1),
        q95: times(luck),
        q05: times(-luck),
      },
    },
  } as unknown as ModelResponse;
}

describe("the Monte Carlo story", () => {
  it("compares two runs, so it isn't told as one run's own before and after", () => {
    expect(hasOwnBefore(futures())).toBe(false);
    expect(hasOwnBefore({ model: { id: "economy.market" } } as ModelResponse)).toBe(true);
  });

  it("says how far 9 in 10 futures reach, only while the gap reads as a percentage", () => {
    // 1.645 / sqrt(1 − 0.64) = 2.742, to two figures.
    expect(explain(null, futures())).toMatch(
      /^A forecast for period 40 .*wrong by 2\.7% either way/,
    );
    expect(explain(null, futures({ sigma: 10 }))).toBeNull();
  });

  it("names the cause when one setting changed", () => {
    const why = (from: Parameters<typeof futures>[0], to: typeof from) =>
      explain(futures(from), futures({ ...from, ...to }));
    expect(why({}, { sigma: 2 })).toMatch(/twice as much.*Bigger shocks/);
    expect(why({ sigma: 2 }, { sigma: 1 })).toMatch(/50% less.*Smaller shocks/);
    expect(why({}, { rho: 0.9 })).toMatch(/more.*longer to fade/);
    expect(why({}, { rho: 0.5 })).toMatch(/less.*fades sooner/);
    expect(why({}, { seed: 2 })).toMatch(/hardly moved.*2,000/);
    expect(why({ n: 20 }, { seed: 2 })).toMatch(/moved too: 20 futures are too few/);
    expect(why({}, { n: 5000 })).toMatch(/didn't move.*depends less on luck/);
    expect(why({}, { horizon: 60 })).toContain("the band stops growing");
    expect(why({ horizon: 2 }, { horizon: 4 })).toContain("the more wrong you could be");
    expect(why({}, { a: 0.5 })).toMatch(/50% less.*how weakly/);
    expect(why({}, { sigma: 2, seed: 2 })).toBeNull();
    // Running the same settings again must not take the answer away.
    expect(why({}, {})).toBe(explain(null, futures({})));
  });
});

describe("the projectile reasons", () => {
  const launch = (p: Record<string, number> = {}, rtol = 1e-9) => {
    const parameters = {
      initial_speed: 20,
      launch_angle_deg: 45,
      launch_height: 0,
      mass: 1,
      drag_coefficient: 0,
      gravity: 10,
      ...p,
    };
    // With no air and level ground: v² sin 2θ / g, 2 v sin θ / g and v² sin² θ / 2g.
    const a = (parameters.launch_angle_deg * Math.PI) / 180;
    const { initial_speed: v, gravity: g } = parameters;
    return {
      model: { id: "physics.projectile" },
      parameters,
      solver: { method: "DOP853", rtol, atol: 1e-12 },
      series: { t: [0, 1] },
      analytical: {
        range: (v * v * Math.sin(2 * a)) / g,
        flight_time: (2 * v * Math.sin(a)) / g,
        max_height: (v * Math.sin(a)) ** 2 / 2 / g,
      },
    } as unknown as ModelResponse;
  };

  it("reads the setting that changed from the runs", () => {
    const names: [string, number, string][] = [
      ["initial_speed", 40, "4 times the range"],
      ["launch_angle_deg", 60, "steeper"],
      ["mass", 3, "mass makes no difference"],
      ["gravity", 5, "Weaker gravity"],
    ];
    for (const [key, value, says] of names)
      expect(explain(launch(), launch({ [key]: value }))).toContain(says);
    expect(
      explain(launch({ launch_angle_deg: 90 }), launch({ launch_angle_deg: 90, gravity: 5 })),
    ).toContain("Thrown straight up");
  });

  it("gives no reason for two changes or a solver setting", () => {
    expect(explain(launch(), launch({ mass: 2, gravity: 5 }))).toBeNull();
    expect(explain(launch(), launch({}, 1e-6))).toBeNull();
  });
});

describe("a first throw in a wind", () => {
  const thrown = (wind_speed: number, range: number, drag = 0.1) =>
    explain(null, {
      model: { id: "physics.projectile" },
      parameters: { launch_angle_deg: 80, drag_coefficient: drag, wind_speed },
      analytical: { range },
    } as unknown as ModelResponse);
  const squared = (wind_speed: number, range: number, launch_angle_deg = 45) =>
    explain(null, {
      model: { id: "physics.projectile.quadratic_drag" },
      parameters: { launch_angle_deg, launch_height: 0, drag_constant: 0.02, wind_speed },
      numerical: { range, max_height: 9 },
      vacuum: { range: 40, max_height: 10 },
    } as unknown as ModelResponse);

  it("says which way the wind blew and where the ball landed", () => {
    expect(thrown(5, 40)).toBe(
      "This throw went 40 m with the wind behind it. More wind would make it go further.",
    );
    expect(thrown(-5, 10)).toContain("went 10 m against the wind");
    expect(thrown(-30, -6)).toContain("landed 6 m behind the cannon");
    // Without air there is nothing for the wind to push with.
    expect(thrown(-30, 40, 0)).not.toContain("wind");
  });

  it("the same with drag that grows with speed squared", () => {
    expect(squared(5, 35)).toMatch(/With the wind behind.*35 m away instead of 40 m/);
    expect(squared(-5, 20)).toContain("With the wind against this throw");
    expect(squared(-30, -6)).toContain("6 m behind the cannon instead of 40 m in front");
    expect(squared(5, 8, 90)).toContain("drifted with the wind: it landed 8 m away");
  });
});

describe("a first throw", () => {
  const first = (range: number, drag: number, angle = 45) =>
    explain(null, {
      model: { id: "physics.projectile" },
      parameters: { launch_angle_deg: angle, drag_coefficient: drag },
      analytical: { range },
    } as unknown as ModelResponse);

  it("gives the distance and what would add to it", () => {
    expect(first(34.08, 0.1)).toBe(
      "This throw went 34.1 m. A faster launch, thinner air or weaker gravity would make it go further.",
    );
    expect(first(40.79, 0)).not.toContain("air");
    expect(first(0, 0.1, 90)).toBeNull();
  });
});
