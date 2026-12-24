import { describe, expect, it } from "vitest";

import { foundations } from "./foundations";

/** Small hand-made responses: only the fields the answers read, worked out below by hand. */
type Id = keyof typeof foundations;
function answer(id: Id, r: object): string {
  const text = (foundations[id] as (r: unknown) => string | null)(r);
  expect(text).not.toBeNull();
  expect(text).not.toMatch(/^(Yes|No|Not yet)\b/);
  expect(text).not.toMatch(/NaN|undefined|null|Infinity|—/);
  expect(text!.split(/\s+/).length).toBeLessThanOrEqual(65);
  expect(text!.match(/[.!?](?=\s|$)/g)!.length).toBeLessThanOrEqual(3);
  return text!;
}

describe("kinematics", () => {
  /** suvat: v = u + aT, s = uT + ½aT²; the distance adds the two sides of the turn, u²/2|a|. */
  const line = (u: number, a: number, T: number) => {
    const turn = u * a < 0 && -u / a < T ? -u / a : null;
    const s = u * T + 0.5 * a * T * T;
    const out = (u * u) / (2 * Math.abs(a));
    return answer("physics.foundations.kinematics", {
      setup: { kind: "line", u, a, duration: T },
      projectile: null,
      line: {
        v_end: u + a * T,
        s_end: s,
        distance: turn === null ? Math.abs(s) : out + 0.5 * Math.abs(a) * (T - turn) ** 2,
        turnaround_time: turn,
      },
    });
  };

  it("names the turning point, the gradient and the area", () => {
    // 4 m/s, −2 m/s², 5 s: stops at 2 s after 4 m, then 9 m back: −5 m, 13 m in all.
    const t = line(4, -2, 5);
    expect(t).toContain("stops for an instant at 2 s and comes back");
    expect(t).toContain("acceleration, −2 m/s²");
    expect(t).toContain("displacement, −5 m, although the object travels 13 m in total");
    expect(line(4, -2, 4)).toContain("displacement, 0 m, although the object travels 8 m");
  });

  it("says speeding up, slowing down, stopping, steady and still", () => {
    expect(line(4, 2, 5)).toContain("speeds up the whole time, from 4 m/s to 14 m/s");
    expect(line(-3, -1, 2)).toContain("speeds up the whole time, from 3 m/s to 5 m/s");
    expect(line(0, 3, 4)).toContain("speeds up the whole time, from 0 m/s to 12 m/s");
    expect(line(4, -1, 2)).toContain("slows down the whole time, from 4 m/s to 2 m/s");
    expect(line(4, -2, 2)).toContain("has just stopped after 2 s");
    expect(line(5, 0, 4)).toContain("steady 5 m/s");
    expect(line(5, 0, 4)).toContain("20 m after 4 s");
    expect(line(0, 0, 4)).toContain("never moves");
  });

  const flight = (p: object, g = 10) =>
    answer("physics.foundations.kinematics", {
      setup: { kind: "projectile", g },
      line: null,
      projectile: { ux: 10, uy: 10, apex_time: 1, range: 20, max_height: 5, ...p },
    });

  it("covers every kind of throw", () => {
    expect(flight({})).toContain("stays at 10 m/s because nothing pushes it sideways");
    expect(flight({})).toContain("climbs for 1 s and then falls");
    expect(flight({ uy: 0, apex_time: 0 })).toContain("falls faster and faster");
    expect(flight({ ux: 0, range: 0 })).toContain("comes straight back down");
    const drag = flight({ drag_range: 15, drag_max_height: 4 });
    expect(drag).toContain("With no air, the horizontal velocity");
    expect(drag).toContain("lands after 15 m instead of 20 m");
    expect(flight({ ux: 0, range: 0, drag_range: 0, drag_max_height: 4 })).toContain(
      "only reaches 4 m instead of 5 m",
    );
    expect(flight({ drag_range: 20 - 1e-9, drag_max_height: 5 })).toContain("hardly changes");
  });
});

describe("SHM", () => {
  it("names mass and spring, and says the amplitude does not matter", () => {
    const t = answer("physics.foundations.shm", {
      setup: { kind: "spring" },
      shm: { period: 2 * Math.PI * Math.sqrt(0.5 / 20) },
    });
    expect(t).toContain("The mass and the spring set the period, 0.993 s");
    expect(t).toContain("amplitude makes no difference");
  });

  it("gives the small-angle error of the pendulum at every size", () => {
    // Series for the exact period: 1 + θ²/16 + 11θ⁴/3072 + ...
    const at = (deg: number) => {
      const th = (deg * Math.PI) / 180;
      const period = 2 * Math.PI * Math.sqrt(1 / 9.81);
      return answer("physics.foundations.shm", {
        setup: { kind: "pendulum", theta0_deg: deg },
        shm: { period, period_exact: period * (1 + th ** 2 / 16 + (11 * th ** 4) / 3072) },
      });
    };
    expect(at(1)).toContain(
      "At 1° the amplitude hardly matters: the exact period is less than 0.1%",
    );
    expect(at(10)).toContain("0.19% longer"); // (π/18)²/16 = 0.0019
    expect(at(60)).toContain("7.3% longer"); // 0.0685 + 0.0043
    expect(at(60)).toContain("60° is a wide swing");
    expect(at(10)).toContain("The mass makes no difference");
  });
});

describe("gravity", () => {
  const orbit = (ratio: number, period: number) =>
    answer("physics.foundations.gravity", {
      setup: { kind: "circular_orbit" },
      line: null,
      orbit: { g_surface: 10, g_orbit: 10 * ratio, period },
    });

  it("compares the orbit with the surface, and picks a sensible unit of time", () => {
    expect(orbit(0.25, 7200)).toContain("2.5 N/kg, 4 times weaker than at the surface");
    expect(orbit(0.88, 5400)).toContain("88% of its strength at the surface");
    expect(orbit(0.88, 5400)).toContain("once round every 90 minutes");
    expect(orbit(0.999, 60)).toContain("almost the same as at the surface");
    expect(orbit(0.1, 86400 * 27)).toContain("every 27 days");
    expect(orbit(0.1, 86400 * 3652.5)).toContain("every 10 years");
    expect(orbit(0.1, 86400)).toContain("every 24 hours");
  });

  // x₀/(d − x₀) = √(M₁/M₂), from GM₁/x² = GM₂/(d − x)².
  const line = (m1: number, m2: number, between = true) =>
    answer("physics.foundations.gravity", {
      setup: { kind: "field_on_line", m1, m2 },
      orbit: null,
      line: { null_point: 100 / (1 + Math.sqrt(m2 / m1)), null_between_surfaces: between },
    });

  it("puts the null point nearer the lighter body", () => {
    expect(line(81, 1)).toContain("90 m from body 1's centre");
    expect(line(81, 1)).toContain("9 times further from body 1 than from body 2");
    expect(line(1, 81)).toContain("9 times further from body 2 than from body 1");
    expect(line(1, 1)).toContain("exactly halfway");
    expect(line(1.05, 1)).toContain("a little closer to body 2");
  });

  it("says when the pulls cancel nowhere in the space between", () => {
    expect(line(1e9, 1, false)).toContain("body 1 is so heavy");
    expect(line(1, 1e9, false)).toContain("all the way to body 1's surface");
  });
});

describe("collisions", () => {
  /** Velocities in, everything else from ½mv² and mv. */
  const hit = (
    m: [number, number],
    u: [number, number],
    v: [number, number],
    outcome: string,
    setup: object = { kind: "collision_1d" },
  ) => {
    const ke = (i: number, w: number[]) => 0.5 * m[i]! * w[i]! ** 2;
    const total = (w: number[]) => ke(0, w) + ke(1, w);
    return answer("physics.foundations.collisions", {
      setup,
      outcome,
      bodies: m.map((mass, i) => ({
        mass,
        p_before: [mass * u[i]!, 0],
        ke_before: ke(i, u),
        ke_after: ke(i, v),
      })),
      ke_before: total(u),
      ke_after: total(v),
      ke_change: total(v) - total(u),
      impulse_magnitude: Math.abs(m[1] * (v[1] - u[1])),
    });
  };

  it("elastic: the total stays and one body passes energy on", () => {
    // 1 kg at 4 m/s into 3 kg at rest: −2 and 2 m/s, so 8 J = 2 J + 6 J.
    const t = hit([1, 3], [4, 0], [-2, 2], "elastic");
    expect(t).toContain("8 J before and 8 J after");
    expect(t).toContain("body 1 passes 6 J to body 2");
    expect(hit([3, 1], [0, -4], [-2, 2], "elastic")).toContain("body 2 passes 6 J to body 1");
    expect(hit([1, 1], [2, -2], [-2, 2], "elastic")).toContain("each body even keeps");
  });

  it("inelastic, sticking and stopping dead", () => {
    // 2 kg at 5 m/s sticks to 3 kg: 25 J before, ½·5·2² = 10 J after.
    const stuck = hit([2, 3], [5, 0], [2, 2], "perfectly_inelastic");
    expect(stuck).toContain("15 J of the 25 J of kinetic energy");
    expect(stuck).toContain("stick together");
    const dead = hit([1, 1], [4, -4], [0, 0], "perfectly_inelastic");
    expect(dead).toContain("all 16 J of kinetic energy");
    expect(dead).toContain("stop dead");
    const some = hit([2, 1], [3, -1], [1, 3], "inelastic"); // 9.5 J to 5.5 J
    expect(some).toContain("4 J of the 9.5 J");
    expect(some).toContain("Total momentum is the same");
  });

  it("explosions: from rest the lighter part takes more", () => {
    // 1 kg at −3 and 3 kg at 1 m/s: 4.5 + 1.5 = 6 J.
    const rest = { kind: "explosion_1d", u: 0 };
    const t = hit([1, 3], [0, 0], [-3, 1], "explosion", rest);
    expect(t).toContain("6 J of stored energy becomes kinetic energy");
    expect(t).toContain("the lighter one leaves faster and takes 4.5 J");
    expect(hit([2, 2], [0, 0], [-1, 1], "explosion", rest)).toContain("half each");
    const moving = hit([1, 1], [2, 2], [0, 4], "explosion", { kind: "explosion_1d", u: 2 });
    expect(moving).toContain("4 J of stored energy"); // 8 J − 4 J
    expect(moving).not.toContain("lighter");
  });

  it("no contact, energy from nowhere, and rounded 2-D inputs", () => {
    expect(hit([1, 1], [4, 0], [4, 0], "elastic")).toContain("never push on each other");
    expect(hit([1, 1], [0, 0], [0, 0], "perfectly_inelastic")).toContain("never push");
    const plane = { kind: "collision_2d" };
    const gained = hit([1, 1], [4, 0], [-1, 5], "energy_gained", plane); // 8 J to 13 J
    expect(gained).toContain("5 J more kinetic energy after than before");
    const near = hit([1, 1], [4, 0], [0.0005, 3.9995], "inelastic", plane);
    expect(near).toContain("Almost all the energy");
  });
});

describe("decay", () => {
  const run = (n0: number, value: number | null, left = 3) =>
    answer("physics.foundations.decay", {
      parameters: { n0, half_life: 10 },
      decay: { first_run_final: left, estimates: [{ method: "first_run", value }] },
    });

  it("is steady only with enough nuclei", () => {
    expect(run(1000, 9.8)).toContain("Random decays give a steady half-life");
    expect(run(1000, 9.8)).toContain("9.8 time units, and the true value is 10 time units");
    expect(run(200, 10.4)).toContain("fairly steady");
    expect(run(99, 12)).toContain("don't give a steady half-life");
    expect(run(1, null, 1)).toContain("only 1 nucleus.");
    expect(run(1000, null, 507)).toContain("still 507 left at the end");
  });
});

describe("uncertainty", () => {
  const make = (p: object, u: object) =>
    answer("physics.foundations.uncertainty", {
      parameters: { a: 10, b: 5, error_shape: "uniform", ...p },
      result: { mc_sd: 1.27, mc_max_deviation: 2.4, ...u },
    });
  // 10 ± 0.1 times 5 ± 0.2: 10·0.2 + 5·0.1 = 2.5; the worst corner is 10.1 × 5.2 − 50 = 2.52.
  const product = { value: 50, ib_absolute: 2.5, exact_deviation: 2.52 };

  it("puts the IB rule beside the worst case and the usual spread", () => {
    const t = make({ operation: "multiply" }, product);
    expect(t).toContain("The answer, 50, could be off by about 2.5 either way");
    expect(t).toContain("the true worst case is more, 2.52");
    expect(t).toContain("standard deviation is 1.27");
  });

  it("is exact for sums, differences and a power of 1, whatever rounding leaves", () => {
    const sum = { value: 15, ib_absolute: 0.3, exact_deviation: 0.3 + 1e-15 };
    for (const p of [
      { operation: "add" },
      { operation: "subtract" },
      { operation: "power", exponent: 1 },
    ]) {
      expect(make(p, sum)).toContain("exactly the worst case");
      expect(make(p, sum)).not.toContain("about");
    }
    const zero = { value: 5.6e-17, ib_absolute: 0.3, exact_deviation: 0.3 };
    expect(make({ operation: "subtract", a: 0.3, b: 0.3 }, zero)).toContain("The answer, 0,");
  });

  it("warns that a normal shape has no limit", () => {
    const t = make(
      { operation: "multiply", error_shape: "normal" },
      { ...product, mc_max_deviation: 9 },
    );
    expect(t).toContain("Δ isn't a limit");
    expect(t).toContain("by up to 9");
  });

  it("does not call a gap below 6 figures a difference", () => {
    const t = make(
      { operation: "multiply" },
      { value: 1, ib_absolute: 2e-6, exact_deviation: 2e-6 * (1 + 1e-9) },
    );
    expect(t).toContain("the same to 6 figures");
  });
});

describe("graphing", () => {
  const make = (lo: number | null, hi: number | null, best: number, fits = true) => {
    const at = (gradient: number | null) => gradient !== null && { gradient, intercept: 0 };
    return answer("physics.foundations.graphing", {
      result: {
        max_line: at(hi) || null,
        min_line: at(lo) || null,
        least_squares: { gradient: best, intercept: 0 },
        gradient_uncertainty: ((hi ?? 0) - (lo ?? 0)) / 2,
        ls_fits_all: fits,
      },
    });
  };

  it("gives the range and how to write it", () => {
    const t = make(1.8, 2.2, 2.01);
    expect(t).toContain("between 1.8 and 2.2");
    expect(t).toContain("2.0 ± 0.2");
    expect(make(-2.2, -1.8, -2)).toContain("between −1.8 and −2.2");
    expect(make(-2.2, -1.8, -2)).toContain("shallowest and steepest");
    expect(make(-2.2, -1.8, -2)).toContain("−2.0 ± 0.2");
    expect(make(-1, 1, 0)).toContain("can't even say whether y goes up or down");
    expect(make(1.8, 2.2, 2.3, false)).toContain("misses at least one bar");
    expect(make(2, 2, 2)).toContain("Only one straight line fits");
  });

  it("says why nothing fits", () => {
    expect(make(null, null, 2)).toContain("no straight line passes through every error bar");
  });
});

describe("market", () => {
  // Qd = 1000 − 50P, Qs = −200 + 100P: P* = (a − c)/150, Q* = (100a + 50c)/150.
  const make = (demand: number, supply: number, at: object = { situation: "equilibrium" }) => {
    const eq = (a: number, c: number) => ({
      equilibrium_price: (a - c) / 150,
      equilibrium_quantity: (100 * a + 50 * c) / 150,
    });
    return answer("economy.foundations.market", {
      parameters: { demand_shift: demand, supply_shift: supply },
      before: eq(1000, -200),
      after: eq(1000 + demand, -200 + supply),
      at_price: at,
    });
  };

  it("names the curve that moved and both directions", () => {
    const more = make(300, 0);
    expect(more).toContain("More demand moved the price up, from $8 to $10.");
    expect(more).toContain("The quantity also goes up, from 600 to 800 units");
    expect(make(0, 300)).toContain("More supply moved the price down, from $8 to $6.");
    expect(make(0, 300)).toContain("The quantity goes up, from 600 to 700 units");
    expect(make(0, -150)).toContain("Less supply moved the price up, from $8 to $9.");
    expect(make(-150, 0)).toContain("Less demand moved the price down, from $8 to $7.");
  });

  it("covers two shifts at once, equal shifts and none", () => {
    expect(make(150, -150)).toContain("both moved the price up, from $8 to $10");
    expect(make(300, 150)).toContain("demand won");
    expect(make(150, 300)).toContain("supply won");
    expect(make(300, 300)).toContain("the price ends where it started, at $8");
    expect(make(300, 300)).toContain("from 600 to 900 units");
    expect(make(0, 0)).toContain("it stays at $8");
    expect(make(200, -300)).toContain("from $8 to $11.33"); // 1700/150
    expect(make(75, 0)).toContain("from $8 to $8.50");
    const short = { situation: "shortage", price: 6, excess_demand: 300 };
    expect(make(0, 0, short)).toContain(
      "At $6, the price you chose to look at, there is a shortage of 300 units",
    );
  });

  it("gets every direction right over a grid of shifts", () => {
    for (let d = -400; d <= 400; d += 100)
      for (let s = -400; s <= 400; s += 100) {
        if (d === 0 && s === 0) continue;
        const text = make(d, s);
        // The direction of P* is the sign of d − s, and of Q* the sign of 2d + s.
        if (d === s) expect(text).toContain("ends where it started");
        else
          expect(text).toMatch(
            d > s
              ? /price (goes )?up,|moved the price up,/
              : /price (goes )?down,|moved the price down,/,
          );
        const q = 2 * d + s;
        if (q !== 0)
          expect(text).toMatch(
            q > 0
              ? /quantity (also )?goes up|Only the quantity/
              : /quantity (also )?goes down|Only the quantity/,
          );
        else expect(text).not.toContain("quantity");
      }
  });
});

describe("intervention", () => {
  /** The same market, P* = 8 and Q* = 600; CS = Q²/100 (½·Q·Q/50), PS = Q²/200. */
  const [p0, q0] = [8, 600];
  const before = {
    consumer_price: p0,
    producer_price: p0,
    consumer_surplus: q0 ** 2 / 100,
    producer_surplus: q0 ** 2 / 200,
    total_welfare: 5400,
  };
  const make = (kind: string, after: object, binding = true) =>
    answer("economy.foundations.intervention", { binding, summary: { kind }, before, after });
  const perUnit = (t: number) => {
    const q = 600 - (t * 100) / 3; // Q falls by t·bd/(b + d)
    const [cs, ps, gov] = [q ** 2 / 100, q ** 2 / 200, t * q];
    return {
      consumer_price: 8 + (2 * t) / 3,
      producer_price: 8 - t / 3,
      consumer_surplus: cs,
      producer_surplus: ps,
      government_balance: gov,
      deadweight_loss: 5400 - cs - ps - gov,
    };
  };

  it("tax and subsidy", () => {
    const tax = make("tax", perUnit(3));
    expect(tax).toContain("the government gains $1500");
    expect(tax).toContain("pay $2 more per unit and sellers keep $1 less");
    expect(tax).toContain("lose $150 more than the government gets");
    const sub = make("subsidy", perUnit(-3));
    expect(sub).toContain("the $2100 it pays out"); // 3 × 700
    expect(sub).toContain("$150 more than they gain");
  });

  it("a percentage tax gives its amount per unit", () => {
    // A tax worth 3 a unit is the tax above, whichever way it is set.
    const text = make("percentage_tax", perUnit(3));
    expect(text).toContain("gains $1500, $3 per unit. Buyers pay $2 more");
  });

  it("a minimum wage: who is hired, who is not, and a wage that changes nothing", () => {
    // W = 10 on the same lines: 500 hired of 800; CS 2500, PS 500 × 10 − 2250 = 2750.
    const text = make("minimum_wage", {
      consumer_price: 10,
      producer_price: 10,
      quantity_traded: 500,
      quantity_supplied: 800,
      excess_demand: -300,
      consumer_surplus: 2500,
      producer_surplus: 2750,
      government_balance: 0,
      deadweight_loss: 150,
    });
    expect(text).toContain("Employers lose $1100");
    expect(text).toContain("workers as a group gain at most $950");
    expect(text).toContain("hire 500 people when 800 want a job, so 300 go without");
    const barely = { ...before, quantity_supplied: 600.01, excess_demand: -0.015 };
    expect(make("minimum_wage", barely)).toContain("Almost nobody gains or loses");
    expect(make("minimum_wage", before, false)).toContain("set it above $8");
  });

  it("a maximum price: sellers always lose, buyers may gain or lose", () => {
    // At P: Qs = 100P − 200, Qd = 1000 − 50P, CS = Qs(20 − P) − Qs²/100, PS = Qs²/200.
    const cap = (P: number) => {
      const qs = 100 * P - 200;
      const cs = qs * (20 - P) - qs ** 2 / 100;
      const ps = qs ** 2 / 200;
      return {
        gain: cs - 3600,
        text: make("price_ceiling", {
          consumer_surplus: cs,
          producer_surplus: ps,
          government_balance: 0,
          excess_demand: 1000 - 50 * P - qs,
          deadweight_loss: 5400 - cs - ps,
        }),
      };
    };
    expect(cap(6).gain).toBe(400);
    expect(cap(6).text).toContain(
      "Sellers lose $1000 from this maximum price, and buyers as a group gain at most $400",
    );
    expect(cap(6).text).toContain("a shortage of 300 units");
    expect(cap(6).text).toContain("$600 of welfare is lost");
    expect(cap(3).text).toContain("lose at least $2000");
    for (let P = 2.5; P < 8; P += 0.5) {
      const { gain, text } = cap(P);
      expect(text).toContain(
        gain === 0 ? "break even" : gain > 0 ? "gain at most" : "lose at least",
      );
    }
  });

  it("a minimum price: the government buys the rest", () => {
    // At 10: Qd = 500, Qs = 800, CS = 2500, PS = 3200, 300 units × $10 = $3000.
    const t = make("price_floor", {
      consumer_surplus: 2500,
      producer_surplus: 3200,
      government_balance: -3000,
      excess_demand: -300,
      deadweight_loss: 2700,
    });
    expect(t).toContain("Sellers gain $1400");
    expect(t).toContain("Buyers lose $1100");
    expect(t).toContain("pays $3000 for the 300 units nobody else buys");
    expect(t).toContain("$2700 of welfare is lost");
  });

  it("limits that change nothing", () => {
    expect(make("price_ceiling", before, false)).toContain("set it below $8");
    expect(make("price_floor", before, false)).toContain("set it above $8");
  });
});

describe("inequality", () => {
  /** G after = G(1 − t)/(1 − t + st); the poorest share is ((1 − t)y + st/n)/(1 − t + st). */
  const make = (t: number, s: number, g = 0.356, y = 0.06) => {
    const total = 1 - t + s * t;
    return answer("economy.foundations.inequality", {
      parameters: { tax_rate: t, transfer_share: s },
      gini_before: g,
      gini_after: (g * (1 - t)) / total,
      shares_change: t > 0 && s > 0 && g > 0,
      groups: [{ share_before: y, share_after: ((1 - t) * y + (s * t) / 5) / total }],
    });
  };

  it("gives the part of the gap closed", () => {
    const text = make(0.2, 1);
    expect(text).toContain("closes 20% of the gap");
    expect(text).toContain("from 0.356 to 0.285");
    expect(text).toContain("from 6% to 8.8%");
    expect(make(0.95, 1)).toContain("closes 95% of the gap");
    expect(make(0.5, 1, 0.8, 0)).toContain("from 0% to 10%");
  });

  it("tax bands: the richest group's average rate is below its marginal rate", () => {
    // The hand example: 11 paid out of 45 is 24.4%, although the last unit is taxed at 40%.
    const bands = (over: object) =>
      answer("economy.foundations.inequality", {
        parameters: {
          tax_rate: 0.2,
          transfer_share: 1,
          bands: { allowance: 10, higher_from: 25, higher_rate: 0.4 },
        },
        gini_before: 0.356,
        gini_after: 0.2592,
        shares_change: true,
        tax_revenue: 14.8,
        groups: [
          { income_before: 6, average_tax_rate: 0, marginal_tax_rate: 0 },
          { income_before: 45, average_tax_rate: 11 / 45, marginal_tax_rate: 0.4 },
        ],
        ...over,
      });
    expect(bands({})).toContain("closes 27% of the gap");
    expect(bands({})).toContain("pays 24.4% of its income in tax, not 40%");
    expect(bands({})).toContain("The poorest group pays 0%");
    // Nobody reaches the higher rate: 0.2 × 35 = 7 of 45, because the first 10 is tax-free.
    const low = bands({
      parameters: { tax_rate: 0.2, bands: { allowance: 10, higher_from: 50, higher_rate: 0.4 } },
      groups: [
        { income_before: 6, average_tax_rate: 0, marginal_tax_rate: 0 },
        { income_before: 45, average_tax_rate: 7 / 45, marginal_tax_rate: 0.2 },
      ],
    });
    expect(low).toContain("15.6% of its income in tax, not 20%: the first 10 of its income is not");
    expect(bands({ tax_revenue: 0, shares_change: false })).toContain("it takes nothing");
  });

  it("covers a tax alone, no tax, no gap and a tiny tax", () => {
    expect(make(0.3, 0)).toContain("doesn't close the gap at all");
    expect(make(0, 1)).toContain("With no tax");
    expect(make(0.2, 1, 0, 0.2)).toContain("There is no gap");
    expect(make(1e-9, 1)).toContain("hardly closes");
  });
});

describe("descriptive", () => {
  const make = (values: number[], outliers: number[] = [], scale = 1, shift = 0) => {
    const x = [...values].sort((a, b) => a - b);
    const mid = x.length / 2;
    return answer("quant.foundations.descriptive", {
      n: x.length,
      sorted_values: x,
      range: x.at(-1)! - x[0]!,
      mean: x.reduce((a, b) => a + b, 0) / x.length,
      median: x.length % 2 ? x[Math.floor(mid)] : (x[mid - 1]! + x[mid]!) / 2,
      ib: { outliers },
      scale,
      shift,
      // Worked out from the changed values themselves, not from the rule for the mean.
      transformed: { mean: x.reduce((a, b) => a + (scale * b + shift), 0) / x.length },
    });
  };

  it("names one outlier and what it does to the mean", () => {
    // Sum 206 of ten values; without 41 it is 165 over nine.
    const t = make([12, 15, 15, 17, 18, 20, 21, 23, 24, 41], [41]);
    expect(t).toContain("The typical value here is 19, the median, and 41 stands out.");
    expect(t).toContain("Take it out and the mean goes from 20.6 to 18.3.");
  });

  it("lists a few outliers and counts many or repeated ones", () => {
    const base = [4, 5, 5, 5, 5, 5, 5, 6];
    expect(make([...base, 50, 60], [50, 60])).toContain("50 and 60 stand out");
    expect(make([...base, 50, 50], [50, 50])).toContain("2 values stand out");
    expect(make([...base, 50, 60, 70, 80], [50, 60, 70, 80])).toContain("4 values stand out");
    expect(make([-40, ...base, 50], [-40, 50])).toContain("with or without them");
  });

  it("covers no outliers and equal values", () => {
    expect(make([1, 3, 5, 7, 9])).toContain("The mean is 5 too");
    expect(make([1, 2, 3, 10])).toContain("The mean is higher, 4,");
    expect(make([1, 8, 9, 10])).toContain("The mean is lower, 7,");
    expect(make([5, 5, 5])).toContain("all 3 values are the same");
  });

  it("says what multiplying and adding did to the mean and the spread", () => {
    const x = [1, 3, 5, 7, 9];
    expect(make(x)).not.toContain("spread");
    expect(make(x, [], 2)).toContain(
      "Multiplying by 2 turns the mean into 10 and multiplies the spread by 2.",
    );
    expect(make(x, [], 1, -4)).toContain(
      "Subtracting 4 turns the mean into 1 and leaves the spread the same, because",
    );
    expect(make(x, [], -3, 10)).toContain(
      "Multiplying by −3 and adding 10 turns the mean into −5 and multiplies the spread by 3,",
    );
  });
});
