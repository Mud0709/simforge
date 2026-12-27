import { describe, expect, it } from "vitest";

import { physicsSystems } from "./physicsSystems";

/** Every answer passes through here: none may open with yes or no, or show a broken number. */
function say(id: keyof typeof physicsSystems, response: unknown): string {
  const text = (physicsSystems[id] as (r: unknown) => string | null)(response);
  expect(text).not.toBeNull();
  expect(text).not.toMatch(/^(yes|no|not yet)\b/i);
  expect(text).not.toMatch(/NaN|undefined|null|Infinity|—/);
  expect(text!.split(/\.\s/).length).toBeLessThanOrEqual(3);
  return text!;
}

/** A spring worked out from its definition: γ = b/2m, ω₀² = k/m, A = F/m / √((ω₀²−ω²)² + 4γ²ω²). */
function spring(
  o: Partial<Record<"m" | "k" | "b" | "F" | "w" | "x0" | "v0" | "T" | "left", number>> = {},
) {
  const { m = 1, k = 25, b = 0.5, F = 0, w = 5, x0 = 0.1, v0 = 0, T = 20, left = 0 } = o;
  const [g, w0] = [b / (2 * m), Math.sqrt(k / m)];
  const regime =
    b === 0 ? "undamped" : g < w0 ? "underdamped" : g === w0 ? "critically_damped" : "overdamped";
  return say("physics.oscillator", {
    parameters: {
      mass: m,
      spring_constant: k,
      damping_coefficient: b,
      drive_amplitude: F,
      drive_angular_frequency: w,
      initial_displacement: x0,
      initial_velocity: v0,
      duration: T,
    },
    derived: {
      regime,
      damping_rate: g,
      natural_angular_frequency: w0,
      damped_period: g < w0 ? (2 * Math.PI) / Math.sqrt(w0 * w0 - g * g) : null,
    },
    steady_state:
      F > 0 && b > 0 ? { amplitude: F / m / Math.hypot(w0 * w0 - w * w, 2 * g * w) } : null,
    diagnostics: { remaining_transient: F > 0 && b > 0 ? left : null },
  });
}

describe("what makes a swing die out", () => {
  it("names the damping and the size of each swing", () => {
    // γ = 0.25, T_d = 2π/√24.9375 = 1.2582 s, e^(−0.31455) = 0.7301.
    expect(spring()).toMatch(/^Damping makes this swing die out.*each swing is 73% as big/);
    // e^(−γT) with b = 1e-5 is 1 − 6.3e-6; with b = 9.9, γT = 4.95 × 2π/0.7053 = 44.
    expect(spring({ b: 0.00001 })).toContain("only less than 0.01% smaller");
    expect(spring({ b: 0.01 })).toContain("only 0.63% smaller");
    expect(spring({ b: 9.9 })).toContain("less than 1% as big");
  });
  it("covers no damping, just enough and too much", () => {
    expect(spring({ b: 0 })).toMatch(/^Nothing makes this swing die out.*as big as the first/);
    // 2√(mk) = 10 kg/s.
    expect(spring({ b: 10 })).toMatch(/just enough.*any less than 10 kg\/s/);
    expect(spring({ b: 40 })).toMatch(/never swings at all.*less than 10 kg\/s/);
  });
  it("says when a push sends a heavily damped mass past the middle once", () => {
    // x = (x₀ + (v₀ + 5x₀)t)e^(−5t) at b = 10: it crosses 0 only if v₀ < −0.5 m/s for x₀ = 0.1.
    expect(spring({ b: 10, v0: -0.6 })).toContain("go past the middle once");
    for (const v0 of [-0.4, 0.6]) expect(spring({ b: 10, v0 })).not.toContain("once");
    // At b = 26 the slow and fast rates are 1 and 25 per second: the limit is v₀ = −2.5 m/s.
    expect(spring({ b: 26, v0: -2.6 })).toContain("go past the middle once");
    expect(spring({ b: 26, v0: -2.4 })).not.toContain("once");
    // At b = 10 and v₀ = −0.501 it crosses at 0.1/0.001 = 100 s, long after the run.
    expect(spring({ b: 10, v0: -0.501 })).not.toContain("once");
    expect(spring({ b: 10, v0: -0.501, T: 101 })).toContain("go past the middle once");
    expect(spring({ b: 26, x0: -0.1, v0: 2.6 })).toContain("go past the middle once");
  });
  it("says when nothing moves", () => {
    expect(spring({ x0: 0 })).toMatch(/^There is no swing.*nothing pushes it/);
    // F/k = 2.5/25 = 0.1 m: the push holds the spring exactly where the mass starts.
    expect(spring({ F: 2.5, w: 0 })).toMatch(/^There is no swing.*steady push/);
  });
  it("covers a push, with and without damping", () => {
    // At ω₀: A = F/(bω₀) = 1/(0.5 × 5) = 0.4 m.
    expect(spring({ F: 1 })).toMatch(
      /^The push stops this swing.*reach 0\.4 m each side.*middle\.$/,
    );
    expect(spring({ F: 1, left: 0.2 })).toContain("needs longer than 20 s");
    // One push at 0.1 rad/s takes 62.8 s.
    expect(spring({ F: 1, w: 0.1 })).toContain("One push takes 62.8 s");
    expect(spring({ F: 1e-6 })).toContain("4 × 10⁻⁷ m");
    expect(spring({ F: 1, w: 0 })).toMatch(/even with a push.*settles 0\.04 m from/);
    expect(spring({ F: 1, b: 0 })).toMatch(/^Nothing.*in time.*bigger/);
    expect(spring({ F: 1, b: 0, w: 4 })).toMatch(/^Nothing.*takes it out at others/);
    expect(spring({ F: 1, b: 0, w: 0 })).toMatch(/^Nothing.*moves the middle/);
  });
});

/** The exact resonance curve on a grid of 50 rates. */
function sweep(b: number, [low, high]: [number, number] = [0.5, 15], missed = false) {
  const [k, g] = [25, b / 2];
  const A = (w: number) => 1 / Math.hypot(k - w * w, b * w);
  const top = k - 2 * g * g;
  const exact = top > 0 ? Math.sqrt(top) : null;
  const found = missed ? low : Math.min(high, Math.max(low, exact ?? 0));
  const text = say("physics.oscillator.resonance_sweep", {
    parameters: {
      mass: 1,
      spring_constant: k,
      drive_amplitude: 1,
      omega_min: low,
      omega_max: high,
    },
    peak: {
      angular_frequency: found,
      amplitude: A(found),
      exact_angular_frequency: exact,
      exact_amplitude: exact && A(exact),
    },
  });
  return { text, A };
}

describe("how fast to push", () => {
  it("gives the best rate and compares it with the spring's own", () => {
    // √24.5 = 4.950 rad/s = 0.788 Hz; A = 1/√24.75 = 0.201 m against F/k = 0.04 m.
    expect(sweep(1).text).toMatch(
      /^The mass swings most when you push about 0\.79 times a second \(4\.95 rad\/s\), reaching 0\.201 m each side.*close to.*only move it 0\.04 m\.$/,
    );
    // √(25 − 18) = 2.65 rad/s; A/(F/k) = 25/(6 × 4) = 1.04, too little to boast about.
    expect(sweep(6).text).toMatch(
      /2\.65 rad\/s\).*no damping it would be 5 rad\/s.*do better here\.$/,
    );
  });
  it("covers no peak, a peak outside the range and a peak the sweep missed", () => {
    expect(sweep(8).text).toMatch(/^The slower you push this one.*0\.5 rad\/s/);
    expect(sweep(1, [6, 15]).text).toMatch(
      /slowest push tried, 6 rad\/s.*slower still, about 4\.95/,
    );
    expect(sweep(1, [0.5, 4]).text).toMatch(/fastest push tried, 4 rad\/s.*faster still/);
    expect(sweep(1, [0.5, 15], true).text).toContain("this sweep missed it");
  });
  it("picks the biggest swing in the range, whatever the damping", () => {
    for (let b = 0.1; b < 10; b += 0.3)
      for (const range of [
        [0.5, 15],
        [6, 15],
        [0.5, 3],
      ] as [number, number][]) {
        const { text, A } = sweep(b, range);
        const w = Number(/([\d.]+) rad\/s/.exec(text)![1]);
        for (let x = range[0]; x <= range[1]; x += 0.05)
          expect(A(x), `b ${b} at ${x}: ${text}`).toBeLessThanOrEqual(A(w) * 1.001);
      }
  });
});

/** Two blocks of mass m, M at u, U that meet once: v = V ∓ e(u − U)·(other mass)/(m + M). */
function hit(m: number, M: number, u: number, U: number, e: number, extra: object = {}) {
  const V = (m * u + M * U) / (m + M);
  const v = [V - (e * M * (u - U)) / (m + M), V + (e * m * (u - U)) / (m + M)];
  const [ke0, ke1] = [0.5 * (m * u * u + M * U * U), 0.5 * (m * v[0]! ** 2 + M * v[1]! ** 2)];
  return {
    events_total: 1,
    wall_events: 0,
    restitution: e,
    wall_restitution: 1,
    stopped_reason: "no_more_events",
    ke0,
    ke_end: ke1,
    dke_total: ke1 - ke0,
    v_end: v,
    ...extra,
  };
}
const line = (r: object) => say("physics.collisions.line", r);
const discs = (r: object) => say("physics.collisions.discs", r);

describe("what a collision keeps and loses", () => {
  it("covers bouncy, dull and sticking hits", () => {
    expect(line(hit(1, 3, 1, -1, 1))).toMatch(/^This collision lost nothing.*perfectly bouncy/);
    // Loss ½μ(1 − e²)c² = 0.5 × 2/3 × 0.75 × 16 = 4 J of 9.5 J = 42%.
    expect(line(hit(2, 1, 3, -1, 0.5))).toMatch(
      /^This collision kept all the momentum and lost 42%/,
    );
    // 1 kg at 1 and 3 kg at −1 stick at −0.5: 2 J falls to 0.5 J.
    expect(line(hit(1, 3, 1, -1, 0))).toMatch(/lost 75%.*stuck together.*keep moving/);
    expect(line(hit(1, 1, 1, -1, 0))).toMatch(/lost all of the kinetic energy.*and stopped/);
    expect(line(hit(1, 3, 1, -1, 0, { v_end: [0, 0, 1] }))).not.toContain("keep moving");
    expect(discs(hit(1, 1, 2, 0, 1, { events_total: 3 }))).toMatch(
      /^These 3 collisions.*Two discs/,
    );
  });
  it("covers walls", () => {
    const wall = { events_total: 3, wall_events: 2 };
    expect(line(hit(1, 1, 2, 0, 1, wall))).toMatch(
      /^When the blocks.*each hit on a wall.*No kinetic/,
    );
    expect(line(hit(2, 1, 3, -1, 0.5, wall))).toContain(
      "lost 42% of the kinetic energy when blocks",
    );
    const soft = { ...wall, wall_restitution: 0.5, restitution: 1, dke_total: -1, ke0: 10 };
    expect(line(hit(1, 1, 2, 0, 1, soft))).toContain("lost 10% of the kinetic energy at the walls");
    expect(discs(hit(1, 1, 2, 0, 1, { ...soft, restitution: 0.9 }))).toMatch(
      /10% of the kinetic energy\./,
    );
    const only = { events_total: 2, wall_events: 2 };
    expect(discs(hit(1, 1, 2, 0, 1, only))).toMatch(/^A bounce off a wall keeps all/);
    expect(discs(hit(1, 1, 2, 0, 1, { ...soft, ...only }))).toMatch(
      /^Bouncing off the wall lost 10%/,
    );
  });
  it("covers no collision and a run cut short", () => {
    const none = { events_total: 0, dke_total: 0 };
    expect(line(hit(1, 1, 2, 0, 1, none))).toMatch(/^There was no collision.*heading for anything/);
    expect(line(hit(1, 1, 2, 0, 1, { ...none, stopped_reason: "duration" }))).toContain("longer");
    expect(discs(hit(1, 1, 0, 0, 1, none))).toContain("none of the discs move");
    const cut = { events_total: 1000, stopped_reason: "event_cap" };
    expect(line(hit(2, 1, 3, -1, 0.5, cut))).toMatch(/^These 1,000.*limit of 1,000 collisions/);
  });
});

/** An orbit from its start: s of escape speed, at `slant` radians away from straight sideways. */
function ellipse(s: number, slant = 0) {
  const [mu, r] = [4e14, 7e6];
  const escape = Math.sqrt((2 * mu) / r);
  const v = s * escape;
  const h = r * v * Math.cos(slant);
  const e = Math.sqrt(Math.max(0, 1 + (h * h * (v * v - (2 * mu) / r)) / (mu * mu)));
  const a = 1 / (2 / r - (v * v) / mu);
  const text = say("physics.orbits.two_body", {
    elements: {
      mu,
      e,
      h: -h,
      speed0: v,
      escape_speed0: escape,
      periapsis: a * (1 - e),
      apoapsis: a * (1 + e),
    },
  });
  return { text, e };
}

describe("the shape of an orbit", () => {
  it("covers a circle, nearly round, fast, slow and slanted starts", () => {
    expect(
      say("physics.orbits.two_body", {
        elements: {
          mu: 1,
          e: 0,
          h: 1,
          speed0: 1,
          escape_speed0: Math.SQRT2,
          periapsis: 1,
          apoapsis: 1,
        },
      }),
    ).toMatch(/orbit is a circle/);
    // e = 2s² − 1 = 0.0225 at 71.5%: (1 + e)/(1 − e) = 1.046.
    expect(ellipse(0.715).text).toMatch(/nearly round.*4\.6% further/);
    // e = 0.62: 1.62/0.38 = 4.3.
    expect(ellipse(0.9).text).toMatch(
      /^The starting speed decides.*at 90%.*swings out.*4\.3 times/,
    );
    // e = 0.5: 1.5/0.5 = 3.
    expect(ellipse(0.5).text).toMatch(/only 50%.*pulls it inwards.*3 times/);
    expect(ellipse(0.7, 0.8).text).toMatch(/speed and direction.*at a slant/);
  });
  it("calls an orbit round or stretched only when it is", () => {
    for (let s = 0.2; s < 0.99; s += 0.01)
      for (const slant of [0, 0.005, 0.05, -0.3, 1]) {
        const { text, e } = ellipse(s, slant);
        expect(/nearly round|circle\.$/.test(text), `${s} ${slant} ${e}: ${text}`).toBe(e < 0.1);
        if (/swings out/.test(text)) expect(s).toBeGreaterThan(Math.SQRT1_2);
        if (/pulls it inwards/.test(text)) expect(s).toBeLessThan(Math.SQRT1_2);
      }
  });
});

describe("where pressure comes from", () => {
  const gas = (z: number | null, o: object = {}) =>
    say("physics.kinetic.gas", {
      events: 1500,
      pair_events: 300,
      equilibrated: z !== null,
      z,
      z_se: z && 0.001,
      ...o,
    });
  it("counts the wall hits and compares with an ideal gas", () => {
    expect(gas(1.02)).toMatch(
      /^Pressure comes from the discs hitting.*1,200 hits.*about 2% higher/,
    );
    expect(gas(1.88)).toContain("about 1.9 times that of an ideal gas");
    expect(gas(1.002)).toContain("too close for this run");
    expect(gas(0.9)).toMatch(/in this run\.$/);
    expect(gas(null)).toMatch(/settle down, so raise the number/);
    expect(
      physicsSystems["physics.kinetic.gas"]!({ events: 5, pair_events: 5 } as never),
    ).toBeNull();
  });
});
