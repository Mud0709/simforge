import { describe, expect, it } from "vitest";

import { economy } from "./economy";

/**
 * The responses here come from small simulators written straight from each model's structural
 * equations (not the backend's reduced recurrences), so a claim is checked against numbers the
 * answer's own code did not produce.
 */
type Shock = [kind: string, size: number, start?: number, persistence?: number];
const profile = ([kind, size, start_period = 5, persistence = 1]: Shock) => ({
  kind,
  profile: { size, start_period, persistence },
});
const at = ([, size, start = 5, rho = 1]: Shock, t: number) =>
  t < start ? 0 : size * rho ** (t - start);
const sum = (shocks: Shock[], kinds: string[], t: number) =>
  shocks.filter(([k]) => kinds.includes(k)).reduce((acc, s) => acc + at(s, t), 0);
const permanent = (shocks: Shock[], kinds: string[]) =>
  shocks
    .filter(([k, , , rho = 1]) => kinds.includes(k) && rho === 1)
    .reduce((acc, [, size]) => acc + size, 0);
const range = (n: number) => Array.from({ length: n + 1 }, (_, t) => t);

/** The answer, checked for what every answer must satisfy. */
function ask(id: keyof typeof economy, r: unknown): string {
  const text = (economy[id] as (r: unknown) => string | null)(r);
  expect(text).not.toBeNull();
  expect(text).not.toMatch(/^(yes|no|not yet)\b/i);
  expect(text).not.toMatch(/NaN|undefined|null|Infinity|—/);
  expect(text!.split(" ").length).toBeLessThanOrEqual(66);
  return text!;
}

// --- Multiplier: Y_t = A_t + c[(1 - tau) Y_(t-1) - T_(t-1)] - m Y_(t-1), as changes ---

function multiplier(shocks: Shock[], p: Partial<Record<"c" | "tau" | "m", number>> = {}, H = 40) {
  const { c = 0.8, tau = 0.2, m = 0.1 } = p;
  const deviation: number[] = [];
  for (const t of range(H)) {
    const y = deviation[t - 1] ?? 0;
    const taxBefore = t ? sum(shocks, ["lump_sum_tax"], t - 1) : 0;
    deviation.push(
      sum(shocks, ["government_spending", "private_demand"], t) +
        c * ((1 - tau) * y - taxBefore) -
        m * y,
    );
  }
  const k = 1 / (1 - c + c * tau + m);
  const lasting = shocks.some(([, , , rho = 1]) => rho === 1);
  return {
    r: {
      parameters: { mpc: c, tax_rate: tau, import_propensity: m },
      shocks: shocks.map(profile),
      horizon: H,
      periods: range(H),
      deviation,
      summary: {
        multiplier: k,
        tax_multiplier: -c * k,
        long_run_deviation: lasting
          ? k *
            (permanent(shocks, ["government_spending", "private_demand"]) -
              c * permanent(shocks, ["lump_sum_tax"]))
          : null,
      },
    },
    deviation,
    k,
  };
}

describe("multiplier: how far does extra spending spread?", () => {
  const G = "government_spending";
  const T = "lump_sum_tax";
  const say = (...args: Parameters<typeof multiplier>) =>
    ask("economy.multiplier", multiplier(...args).r);

  it("lasting spending: 1/0.46 = 2.17 for every 1, rounds of 54%, 21.7 in all", () => {
    expect(say([[G, 10]])).toBe(
      "Extra spending spreads until output is up by about 2.17 for every 1 spent. Firms pay it " +
        "out as wages, people spend part of that at other firms, and so on, with each round " +
        "about 54% of the one before. Here that adds up to about 21.7 a period.",
    );
    expect(say([["private_demand", 10]])).toContain("2.17 for every 1 spent");
  });
  it("a cut goes the other way", () => {
    expect(say([[G, -10]])).toMatch(/^A spending cut spreads until output is down by about 2.17/);
  });
  it("a tax change: 0.8/0.46 = 1.74, less than spending", () => {
    expect(say([[T, 10]])).toContain("about 1.74 lower for every 1 taken, against 2.17");
    expect(say([[T, -10]])).toContain("about 1.74 higher for every 1 handed back, against 2.17");
    expect(say([[T, 10]], { c: 0, tau: 0, m: 0 })).toContain("doesn't spread at all");
  });
  it("nothing spent again at home when c(1 - tau) = m", () => {
    expect(say([[G, 10]], { c: 0.5, tau: 0, m: 0.5 })).toMatch(
      /^Extra spending hardly spreads here: output ends up about 1 higher/,
    );
    expect(say([[G, -10]], { c: 0, tau: 0, m: 0 })).toContain("1 lower for every 1 cut");
  });
  it("too short to finish: 0.95 a round, 16 rounds by period 20", () => {
    // 10(1 - 0.95^16)/0.05 = 111.97
    expect(say([[G, 10]], { c: 0.95, tau: 0, m: 0 }, 20)).toContain(
      "By period 20 output is 112 higher, on its way to about 200.",
    );
  });
  it("spending that fades", () => {
    // 10, then 5 + 5.4 = 10.4, then 2.5 + 5.616 = 8.1
    expect(say([[G, 10, 5, 0.5]])).toBe(
      "This extra spending spreads for a while and then dies away. Output is 10.4 higher in " +
        "period 6, the biggest change it makes. By period 40 it is close to where it would have been.",
    );
    expect(say([[T, 10, 5, 0]])).toContain("This tax rise spreads for a while");
    expect(say([[G, -10, 38, 0.9]])).toContain(
      "still falling. The change fades, so output comes back up",
    );
    expect(say([[T, -10, 5, 0.98]])).toMatch(/^This tax cut spreads but is dying away\./);
  });
  it("several changes, and changes that cancel", () => {
    expect(
      say([
        [G, 10],
        [T, 10],
      ]),
    ).toContain("These 2 changes together leave output 4.35 higher"); // 2/0.46
    expect(
      say([
        [G, 10],
        ["private_demand", -10],
      ]),
    ).toContain("cancel out");
    expect(
      say([
        [G, 10, 5, 0],
        [G, 10, 6, 0],
      ]),
    ).toContain("by period 40 it was close to");
  });
  it("no change at all", () => {
    expect(say([])).toContain("none was added");
    expect(say([[G, 0]])).toContain("none was added");
  });
  it("sweep: what it says about the end is what the path does", () => {
    for (const kind of [G, T])
      for (const size of [-7, 7])
        for (const rho of [0, 0.5, 0.9, 0.99, 1])
          for (const c of [0.2, 0.8, 0.95])
            for (const H of [6, 12, 60]) {
              const {
                r,
                deviation: d,
                k,
              } = multiplier([[kind, size, 5, rho]], { c, tau: 0.1, m: 0 }, H);
              const text = ask("economy.multiplier", r);
              const end = Math.abs(d.at(-1)!);
              const most = Math.max(...d.map(Math.abs));
              if (text.includes("close to where")) expect(end).toBeLessThanOrEqual(0.05 * most);
              if (text.includes("still rising")) expect(d.at(-1)!).toBeGreaterThan(d.at(-2)!);
              if (text.includes("still falling")) expect(d.at(-1)!).toBeLessThan(d.at(-2)!);
              if (text.includes("Here that adds up")) {
                expect(rho).toBe(1);
                expect(end).toBeGreaterThan(0.94 * k * 7 * (kind === T ? c : 1));
              }
            }
  });
});

// --- AD-AS: x = d + eta (m - p) and p = p_(t-1) + kappa x + s, solved together each period ---

function adAs(shocks: Shock[], p: { eta?: number; kappa?: number } = {}, H = 40) {
  const { eta = 1, kappa = 0.5 } = p;
  const [x, price]: [number[], number[]] = [[], []];
  for (const t of range(H)) {
    const d = sum(shocks, ["demand", "fiscal"], t);
    const m = sum(shocks, ["monetary"], t);
    const s = sum(shocks, ["cost_push"], t);
    const before = price[t - 1] ?? 0;
    x.push((d + eta * (m - before - s)) / (1 + eta * kappa));
    price.push(before + kappa * x[t]! + s);
  }
  return {
    parameters: { eta, kappa },
    shocks: shocks.map(profile),
    horizon: H,
    periods: range(H),
    output_gap: x,
    price,
    summary: {
      long_run_price_change:
        permanent(shocks, ["monetary"]) + permanent(shocks, ["demand", "fiscal"]) / eta,
    },
  };
}

describe("AD-AS: does a shock change output for good?", () => {
  const say = (...args: Parameters<typeof adAs>) => ask("economy.ad_as", adAs(...args));

  it("a lasting shock: 5/1.5 = 3.3% at first, then only prices", () => {
    expect(say([["monetary", 5]])).toBe(
      "This shock didn't change output for good. Output was about 3.3% above normal in period 5, " +
        "but people bought less as prices rose, and by period 40 it was close to normal again. " +
        "What lasts is the change in prices, which end up about 5% higher.",
    );
    expect(say([["demand", -5]])).toMatch(
      /3.3% below normal.*bought more as prices fell.*5% lower/,
    );
  });
  it("one-off demand swings below normal: 5(1/1.5)(1/1.5 - 1) = -1.1", () => {
    expect(say([["demand", 5, 5, 0]])).toMatch(
      /then swung to about 1.1% below normal because prices had gone up\..*Prices ended close to where they started too/,
    );
  });
  it("cost-push: prices up, output down, and the other way", () => {
    expect(say([["cost_push", 3, 5, 0.5]])).toContain(
      "Higher costs pushed prices up and output down",
    );
    expect(say([["cost_push", -3, 5, 0.5]])).toContain(
      "Lower costs pushed prices down and output up",
    );
  });
  it("a big shock stays in log points", () => {
    expect(say([["demand", 60]])).toContain("40 log points above normal"); // 60/1.5
  });
  it("too short: still going back, or still moving away", () => {
    expect(say([["monetary", 5]], {}, 8)).toMatch(/still about 0.99% above normal in period 8/); // 5(2/3)^4
    expect(say([["cost_push", 3, 5, 0.9]], { eta: 0.1, kappa: 0.01 }, 12)).toContain(
      "furthest so far",
    );
  });
  it("a slow shock is not said to have faded", () => {
    const text = say([["monetary", 5, 5, 0.99]]);
    expect(text).not.toContain("faded");
    expect(text).toContain("Prices are still about");
  });
  it("several shocks, cancelling shocks, no shock", () => {
    expect(
      say([
        ["demand", 5],
        ["cost_push", 3, 10, 0.5],
      ]),
    ).toMatch(/^These shocks didn't change/);
    expect(
      say([
        ["demand", 5],
        ["monetary", -5],
      ]),
    ).toContain("cancelled each other out");
    expect(say([])).toContain("There was no shock");
    expect(say([["demand", 0]])).toContain("There was no shock");
  });
  it("sweep: 'close to normal', 'faded' and the price claims match the paths", () => {
    for (const kind of ["demand", "monetary", "cost_push"])
      for (const rho of kind === "cost_push" ? [0, 0.5, 0.9] : [0, 0.5, 0.9, 0.99, 1])
        for (const eta of [0.1, 1, 5])
          for (const kappa of [0.01, 0.5, 5])
            for (const H of [6, 15, 60, 400]) {
              const r = adAs([[kind, 4, 5, rho]], { eta, kappa }, H);
              const text = ask("economy.ad_as", r);
              const most = Math.max(...r.output_gap.map(Math.abs));
              const [x, p] = [r.output_gap.at(-1)!, r.price.at(-1)!];
              const ended = text.includes("close to normal again");
              expect(ended || text.includes("Run it for more periods")).toBe(true);
              if (ended) expect(Math.abs(x)).toBeLessThanOrEqual(0.05 * most);
              if (text.includes("shock faded")) expect(rho ** (H - 5)).toBeLessThanOrEqual(0.05);
              if (text.includes("Prices ended"))
                expect(Math.abs(p)).toBeLessThanOrEqual(0.05 * Math.max(...r.price.map(Math.abs)));
              if (text.includes("which end up"))
                expect(Math.abs(p - r.summary.long_run_price_change)).toBeLessThanOrEqual(
                  0.2 / eta + 1e-9,
                );
            }
  });
});

// --- New Keynesian: x = d - a r_(t-1); pi = pi_(t-1) + kappa x + s; r = phi_pi pi + phi_x x + m ---

interface Nk {
  a?: number;
  kappa?: number;
  phi_pi?: number;
  phi_x?: number;
}
function paths(shocks: Shock[], p: Nk, H: number) {
  const { a = 1, kappa = 0.5, phi_pi = 0.5, phi_x = 0.5 } = p;
  const [x, pi, rate]: [number[], number[], number[]] = [[], [], []];
  for (const t of range(H)) {
    x.push(sum(shocks, ["demand", "fiscal"], t) - a * (rate[t - 1] ?? 0));
    pi.push((pi[t - 1] ?? 0) + kappa * x[t]! + sum(shocks, ["cost_push"], t));
    rate.push(phi_pi * pi[t]! + phi_x * x[t]! + sum(shocks, ["monetary"], t));
  }
  const goal =
    (permanent(shocks, ["demand", "fiscal"]) / a - permanent(shocks, ["monetary"])) / phi_pi;
  return { x, pi, rate, goal };
}
function nk3(shocks: Shock[], p: Nk = {}, H = 40) {
  const { x, pi, rate, goal } = paths(shocks, p, H);
  return {
    parameters: p,
    shocks: shocks.map(profile),
    horizon: H,
    periods: range(H),
    output_gap: x,
    inflation_gap: pi,
    rate_gap: rate,
    summary: { steady_state_inflation_gap: goal },
  };
}

describe("New Keynesian: can the central bank bring the economy back to normal?", () => {
  const say = (...args: Parameters<typeof nk3>) => ask("economy.nk3", nk3(...args));

  it("a demand shock that fades: 1% at once, and the rate up 0.5(0.5) + 0.5(1) = 0.75", () => {
    const text = say([["demand", 1, 5, 0.8]]);
    expect(text).toMatch(/^The central bank brought this economy back to normal by period 40\./);
    expect(text).toContain("Output got to about 1% above normal in period 5");
    expect(text).toContain("raised the real interest rate by up to 0.75 percentage points");
    expect(say([["demand", -1, 5, 0.8]])).toContain("cut the real interest rate by up to 0.75");
  });
  it("a lasting demand shock: inflation settles at D/(a phi_pi) = 4", () => {
    expect(say([["demand", 2]])).toMatch(
      /got output back to normal, but not inflation\. Inflation settles at about 4 percentage points above target\. Demand stays stronger/,
    );
    expect(say([["fiscal", -2]])).toMatch(/4 percentage points below target\. Demand stays weaker/);
  });
  it("a lasting monetary shock: inflation settles at -M/phi_pi = -2", () => {
    expect(say([["monetary", 1]])).toMatch(
      /2 percentage points below target\. The bank keeps setting interest rates 1 percentage point higher than its rule says, so inflation has to stay below target/,
    );
  });
  it("the bank's own temporary move", () => {
    expect(say([["monetary", -1, 5, 0.5]])).toMatch(
      /^The central bank knocked this economy off itself/,
    );
  });
  it("several shocks, one of them lasting", () => {
    expect(
      say([
        ["demand", 2],
        ["cost_push", 1, 5, 0.5],
      ]),
    ).toContain("Part of the shock never fades");
    expect(
      say([
        ["demand", 2, 5, 0.5],
        ["cost_push", 1, 5, 0.5],
      ]),
    ).toContain("the shocks faded too");
  });
  it("not yet: with and without a new level for inflation", () => {
    expect(say([["demand", 1, 5, 0.8]], {}, 9)).toContain("It does get there");
    expect(say([["demand", 2]], { phi_pi: 0.01 })).toContain(
      "output gets back, but inflation settles at about 200 percentage points above target",
    );
  });
  it("nothing to fix", () => {
    expect(say([])).toContain("There was no shock");
    expect(
      say([
        ["demand", 1],
        ["fiscal", -1],
      ]),
    ).toContain("cancelled each other out");
  });
  it("sweep over stable settings: 'back to normal' only when both gaps are small", () => {
    let seen = 0;
    for (const kind of ["demand", "monetary", "cost_push"])
      for (const rho of kind === "cost_push" ? [0, 0.9] : [0, 0.8, 0.98, 1])
        for (const kappa of [0.05, 0.5, 2])
          for (const phi_pi of [0.05, 0.5, 1])
            for (const phi_x of [0, 0.4])
              for (const H of [7, 40, 300]) {
                if (kappa * phi_pi >= 2 * (1 - phi_x)) continue;
                const r = nk3([[kind, 2, 5, rho]], { kappa, phi_pi, phi_x }, H);
                const text = ask("economy.nk3", r);
                const goal = r.summary.steady_state_inflation_gap;
                const near = (y: number[], c: number) =>
                  Math.abs(y.at(-1)! - c) <= 0.05 * Math.max(...y.map((v) => Math.abs(v - c)));
                if (!text.includes("hasn't brought")) {
                  seen++;
                  expect(near(r.output_gap, 0) && near(r.inflation_gap, goal)).toBe(true);
                  expect(text.includes("but not inflation")).toBe(rho === 1);
                }
                if (text.includes("faded")) expect(rho ** (H - 5)).toBeLessThanOrEqual(0.05);
              }
    expect(seen).toBeGreaterThan(50);
  });
});

// --- Impulse responses: the same model, a unit shock at lag 0 ---

function metrics(y: number[], steady: number) {
  const far = y.map((v) => Math.abs(v - steady));
  const most = Math.max(...far);
  const peak = far.indexOf(most);
  let last = -1;
  far.forEach((v, i) => {
    if (v > most / 2) last = i;
  });
  const half_life = most === 0 || last === y.length - 1 ? null : last + 1 - peak;
  return { steady_state: steady, peak_lag: peak, peak_value: y[peak]!, half_life };
}
function impulse(kind: string, rho: number, p: Nk = {}, H = 40) {
  const { x, pi, goal } = paths([[kind, 1, 1, rho]], p, H);
  return {
    horizon: H,
    shock: profile([kind, 1, 1, rho]),
    summary: { output_gap: metrics(x.slice(1), 0), inflation_gap: metrics(pi.slice(1), goal) },
  };
}

describe("impulse responses: how long does a shock last?", () => {
  const say = (...args: Parameters<typeof impulse>) =>
    ask("economy.nk3.impulse_responses", impulse(...args));

  it("names the slower one, with both half-lives", () => {
    // x: 1, -0.75, 0.5(0.25 - 1)... by hand: |x| stays at or below 0.5 from lag 2.
    expect(say("demand", 0)).toMatch(
      /^This shock lasts longer in inflation than in output\. Inflation gets to about 0\.5 percentage points above target and takes 3 periods to fall to half that\. Output gets to about 1% above normal and takes 2 periods\./,
    );
    expect(say("cost_push", 0.5)).toMatch(/^This shock lasts longer in output than in inflation/);
  });
  it("a lasting shock: output fades, inflation moves to 1/(a phi_pi) = 2", () => {
    expect(say("demand", 1)).toMatch(
      /^This shock lasts for good, but.*new level, about 2 percentage points above target/,
    );
    expect(say("demand", 1, {}, 3)).toContain("lasts longer than this run");
    // kappa a phi_pi = 1 and phi_x = 0: inflation is 2 from the first period on.
    expect(say("demand", 1, { kappa: 2, phi_x: 0 })).toContain("goes straight to a new level");
  });
  it("runs that end too soon", () => {
    expect(say("demand", 0, { phi_pi: 0.01 })).toContain("after 39 periods inflation still hasn't");
    expect(say("demand", 0.95, { phi_pi: 0.01, phi_x: 0 }, 5)).toContain(
      "neither output nor inflation",
    );
    const r = impulse("demand", 0);
    r.summary.output_gap.half_life = null;
    expect(ask("economy.nk3.impulse_responses", r)).toContain(
      "after 39 periods output still hasn't",
    );
    r.summary.output_gap.half_life = 3;
    expect(ask("economy.nk3.impulse_responses", r)).toContain(
      "about as long in output as in inflation",
    );
  });
  it("says nothing when output never moved", () => {
    const r = impulse("demand", 0);
    r.summary.output_gap = metrics([0, 0], 0);
    expect(economy["economy.nk3.impulse_responses"]!(r as never)).toBeNull();
  });
});

describe("schools: does the answer depend on which school you ask?", () => {
  const SETS = [
    ["Keynesian", 0.5, 0.2],
    ["Monetarist", 1.5, 0.5],
    ["New Classical (flexible prices, backward-looking expectations)", 1, 1.5],
  ] as const;
  const run = (
    kind: string,
    rho: number,
    H = 40,
    sets: readonly (readonly [string, number, number])[] = SETS,
  ) => ({
    schools: sets.map(([name, a, kappa]) => {
      const { x, pi } = paths([[kind, 1, 1, rho]], { a, kappa, phi_pi: 0.5, phi_x: 0 }, H);
      return { name, output_gap: x.slice(1), inflation_gap: pi.slice(1) };
    }),
  });
  const say = (...args: Parameters<typeof run>) => ask("economy.nk3.schools", run(...args));

  it("one-off demand: inflation is kappa at once, output 1 for all", () => {
    expect(say("demand", 0)).toMatch(
      /^The answer depends on which school you ask\. Inflation gets to about 1\.5 percentage points above target with the New Classical assumptions, against about 0\.2 with the Keynesian ones\. All three still have output getting to about 1% above normal\./,
    );
  });
  it("one-off rate rise: output falls by a, inflation by kappa a", () => {
    expect(say("monetary", 0)).toMatch(
      /1\.5 percentage points below target with the New Classical.*0\.1 with the Keynesian.*1\.5% below normal with the Monetarist.*0\.5% with the Keynesian/,
    );
  });
  it("one-off cost-push: output leads, inflation is the same", () => {
    expect(say("cost_push", 0)).toMatch(
      /school you ask\. Output gets to about 0\.75%.*All three still have inflation/,
    );
  });
  it("sets that agree", () => {
    const same = SETS.map(([n]) => [n, 1, 0.5] as const);
    expect(say("demand", 0, 40, same)).toMatch(/^The answer hardly depends/);
  });
  it("sweep: the named schools are the furthest and the least far", () => {
    for (const kind of ["demand", "monetary", "cost_push"])
      for (const rho of [0, 0.5, 0.9])
        for (const H of [2, 40]) {
          const r = run(kind, rho, H);
          const m = ask("economy.nk3.schools", r).match(
            /Inflation gets to .*? with the (.+?) assumptions, against about \S+ with the (.+?) ones/,
          );
          if (!m) continue;
          const most = r.schools
            .map(
              (s) => [Math.max(...s.inflation_gap.map(Math.abs)), s.name.split(" (")[0]] as const,
            )
            .sort((a, b) => b[0] - a[0]);
          expect([m[1], m[2]]).toEqual([most[0]![1], most[2]![1]]);
        }
  });
  it("says nothing with fewer than two schools", () => {
    expect(economy["economy.nk3.schools"]!({ schools: [] } as never)).toBeNull();
  });
});

describe("sensitivity: which setting matters most?", () => {
  type Row = [
    parameter: string,
    low: number | null,
    high: number | null,
    reason?: string,
    base?: number,
  ];
  const run = (rows: Row[], over: object = {}) => {
    const swing = ([, l, h]: Row) => (l === null || h === null ? null : Math.abs(h - l));
    const order = [...rows].sort((a, b) => (swing(b) ?? Infinity) - (swing(a) ?? Infinity));
    return {
      outcome: "asymptotic_half_life",
      preset: "demand.one_off",
      delta: 0.1,
      base_value: 4,
      tornado: order.map((row) => ({
        parameter: row[0],
        base_parameter_value: row[4] ?? 1,
        low_parameter_value: (row[4] ?? 1) * 0.9,
        high_parameter_value: (row[4] ?? 1) * 1.1,
        low: row[1],
        high: row[2],
        low_reason: row[1] === null ? (row[3] ?? "no value") : null,
        high_reason: row[2] === null ? (row[3] ?? "no value") : null,
        swing: swing(row),
        tied: rows.filter((o) => swing(o) === swing(row)).length > 1,
      })),
      ...over,
    };
  };
  const say = (...args: Parameters<typeof run>) => ask("economy.nk3.sensitivity", run(...args));

  it("one winner, and what makes no difference", () => {
    expect(
      say([
        ["kappa", 5, 3],
        ["a", 4.5, 3.8],
        ["beta", 4, 4],
      ]),
    ).toBe(
      "The setting that matters most here is how fast prices react (κ). Moving κ from 0.9 to 1.1 " +
        "takes the half-life of a gap from 5 to 3 periods. Changing β makes no difference to it.",
    );
    expect(
      say([
        ["kappa", 5, 3],
        ["a", 4.5, 3.8],
      ]),
    ).toContain("Changing a matters least.");
  });
  it("ties of two, three and everything", () => {
    expect(
      say([
        ["kappa", 5, 3],
        ["phi_pi", 5, 3],
        ["beta", 4, 4],
      ]),
    ).toContain("κ and φ_π, both by the same amount");
    expect(
      say([
        ["a", 5, 3],
        ["kappa", 5, 3],
        ["phi_pi", 5, 3],
      ]),
    ).toMatch(/a, κ and φ_π, all by the same amount\. .* periods\.$/);
  });
  it("settings that tip the economy over come first", () => {
    const text = say([
      ["phi_x", 3, null, "unstable: outside"],
      ["kappa", 5, 3],
    ]);
    expect(text).toMatch(
      /^The setting that matters most here is φ_x\. Moving it by 10% can make this economy unstable/,
    );
    expect(text).toContain("Of the others, changing κ matters most.");
    expect(
      say([
        ["phi_x", 3, null, "unstable"],
        ["a", 3, null, "unstable"],
      ]),
    ).toContain("either of them");
  });
  it("no value: at the start, for one setting, for all", () => {
    expect(say([], { base_value: null })).toContain("has no value with these settings");
    expect(
      say([
        ["kappa", 5, 3],
        ["a", null, 4],
      ]),
    ).toContain("This run can't compare a, because");
    expect(
      say([
        ["kappa", null, 3],
        ["a", null, 4],
      ]),
    ).toContain("as soon as a setting moves by 10%");
  });
  it("nothing matters, and why when the shock outlasts the economy", () => {
    expect(
      say([
        ["a", 4, 4],
        ["kappa", 4, 4],
      ]),
    ).toMatch(/^None of these settings matters here\..*at 4 periods\.$/);
    expect(say([["a", 4, 4]], { preset: "demand.persistent" })).toContain(
      "only the shock decides it",
    );
    expect(
      say([
        ["a", 4, 4],
        ["kappa", null, 4],
      ]),
    ).toMatch(/^None of the settings that could be compared/);
  });
  it("a setting that starts at 0 is not said to make no difference", () => {
    const text = say([
      ["kappa", 5, 3],
      ["phi_x", 4, 4, undefined, 0],
    ]);
    expect(text).toContain("φ_x starts at 0, so moving it by 10% does nothing.");
    expect(text).not.toContain("makes no difference");
  });
  it("a result that turns: the biggest gap between ends is not the biggest move", () => {
    // a goes 4 -> 9 at both ends (gap 0.5), kappa 5 -> 3 (gap 2).
    expect(
      say([
        ["kappa", 5, 3],
        ["a", 9, 8.5],
      ]),
    ).toMatch(/not clear-cut here\. Changing κ.*changing a takes/);
  });
  it("shows enough figures to tell two close values apart", () => {
    expect(say([["kappa", 4.001, 3.999]])).toContain("from 4.001 to 3.999 periods");
  });
  it("every outcome has words, an unknown one says nothing", () => {
    for (const outcome of [
      "spectral_radius",
      "sacrifice_ratio",
      "cumulative_output",
      "cumulative_unemployment",
      "inflation_long_run",
    ])
      say([["kappa", 5, 3]], { outcome });
    expect(economy["economy.nk3.sensitivity"]!(run([], { outcome: "other" }) as never)).toBeNull();
  });
});
