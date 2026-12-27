/**
 * Settings the headline number doesn't answer to: the sentence after a run must talk about the
 * number that setting is about. Each case edits one input of a stored run and the outputs that
 * physics, IB economics or the definition of a mean says it changes, worked out by hand.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { guessTopic, wayOf } from "./guess";
import { changeSentence } from "./readings";

/* eslint-disable @typescript-eslint/no-explicit-any */
const after = (model: string, edit: (r: any) => void) => {
  const { response } = JSON.parse(readFileSync(`public/starting/${model}.json`, "utf8"));
  const next = structuredClone(response);
  edit(next);
  return changeSentence(response as ModelResponse, next as ModelResponse, []);
};

describe("changeSentence, on settings beside the headline", () => {
  it("gravity: a smaller planet of the same mass pulls harder at its surface", () => {
    const sentence = after("physics.foundations.gravity", (r) => {
      r.setup.radius = 6371000 / 2;
      r.orbit.g_surface *= 4; // g = GM/r²
      r.orbit.escape_speed_surface *= Math.SQRT2; // v = √(2GM/r)
    });
    expect(sentence).toContain(
      "Field strength at the surface went up from 9.82 N/kg to 39.3 N/kg.",
    );
    expect(sentence).toContain("Escape speed from the surface went up");
  });

  it("gravity: a new orbit is about the speed there and the energy to reach it", () => {
    const sentence = after("physics.foundations.gravity", (r) => {
      r.setup.r_new /= 4;
      r.orbit.speed_new *= 2; // v = √(GM/r)
    });
    expect(sentence).toContain("Speed on the new orbit went up from 3075 m/s to 6149 m/s.");
    expect(sentence).toContain("Energy to get there");
    expect(sentence).not.toContain("Period");
  });

  it("oscillator: says a drive frequency does nothing without a drive", () => {
    expect(
      after("physics.oscillator", (r) => (r.parameters.drive_angular_frequency = 4)),
    ).toContain("The swing the drive keeps up is the same as before: none without a drive.");
    expect(
      after("physics.oscillator", (r) => {
        r.parameters.drive_amplitude = 1;
        r.steady_state = { amplitude: 0.4 }; // at resonance F/(cω) = 1/(0.5 × 5)
      }),
    ).toContain("The swing the drive keeps up went from none without a drive to 0.4 m.");
  });

  it("says a number stayed the same without calling a tiny change none", () => {
    const same = after("physics.foundations.standing_waves", (r) => {
      r.parameters.harmonic = 3;
    });
    expect(same).toContain("Frequency of this harmonic stayed at 440 Hz");
    expect(same).not.toContain("6 figures");
  });

  it("inequality: names a switch to tax bands and back", () => {
    const flat = JSON.parse(
      readFileSync("public/starting/economy.foundations.inequality.json", "utf8"),
    ).response;
    const banded = structuredClone(flat);
    const inputs = banded.parameters ?? banded.setup;
    inputs.bands = { allowance: 10000, basic_rate: 0.2, higher_rate: 0.4 };
    expect(changeSentence(flat, banded, [])).toMatch(/^You switched to tax bands\./);
    expect(changeSentence(banded, flat, [])).toMatch(/^You switched to one tax rate for everyone/);
  });

  it("standing waves: compares the two harmonics", () => {
    expect(
      after("physics.foundations.standing_waves", (r) => {
        r.parameters.harmonic = 3;
        r.result.frequency = 660; // 3 × 220 Hz
      }),
    ).toContain("Frequency of this harmonic went up from 440 Hz to 660 Hz.");
  });

  it("market: elasticity settings are about PED, YED and what sellers take in", () => {
    expect(
      after("economy.foundations.market", (r) => {
        r.parameters.price_change_pct = 20;
        r.demand_elasticity.revenue_after = 8400; // price 12, 700 bought
      }),
    ).toContain("What sellers take in at the new price went up from 8250 to 8400.");
    expect(
      after("economy.foundations.market", (r) => {
        r.parameters.income_effect = 0.3;
        r.income_elasticity.yed = 0.75; // 0.3 × 2000 ÷ 800
      }),
    ).toContain("YED went up from 0.375 to 0.75 since your last run.");
  });

  it("describing data: a class width is about the mean estimated from the classes", () => {
    expect(
      after("quant.foundations.descriptive", (r) => {
        r.class_width = 10;
        r.grouped.estimated_mean = 22; // (5 × 15 + 4 × 25 + 1 × 45) ÷ 10
      }),
    ).toContain("The mean estimated from the classes went up from 21.5 to 22.");
  });

  it("taxes: says what buyers pay, what sellers keep and what is collected", () => {
    const sentence = after("economy.foundations.intervention", (r) => {
      r.parameters.intervention.per_unit = 4.5;
      // 1000 − 50p = −200 + 100(p − 4.5) at p = 11, where 450 are traded.
      Object.assign(r.after, { consumer_price: 11, producer_price: 6.5, government_balance: 2025 });
    });
    expect(sentence).toContain("Price buyers pay went up from 10 to 11 since your last run.");
    expect(sentence).toContain("What sellers keep went down from 7 to 6.5.");
    expect(sentence).toContain("Tax collected went up from 1500 to 2025.");
  });

  it("regression and correlation: a confidence level is about the width of the interval", () => {
    expect(
      after("quant.stats.ols", (r) => {
        r.confidence = 0.99;
        Object.assign(r.coefficients[1], { interval_low: 1.75, interval_high: 2.25 });
      }),
    ).toMatch(/The width of the interval for the slope went up from [\d.]+ to 0\.5\./);
    expect(
      after("quant.stats.correlation", (r) => {
        r.confidence = 0.99;
        for (const p of r.pairs) Object.assign(p.pearson, { interval_low: 0.5, interval_high: 1 });
      }),
    ).toMatch(/The width of the interval for r went up from [\d.]+ to 0\.5\./);
  });

  it("oscillator: a push without damping never settles", () => {
    expect(
      after("physics.oscillator", (r) => {
        r.parameters.damping_coefficient = 0;
        r.parameters.drive_amplitude = 1;
      }),
    ).not.toContain("none without a drive.");
  });

  it("orbits: compares runs whose numbers read best in different units", () => {
    const { response } = JSON.parse(
      readFileSync("public/starting/physics.orbits.two_body.json", "utf8"),
    );
    const next = structuredClone(response);
    const longer = after("physics.orbits.two_body", (r) => {
      r.vy0 = 41000;
      r.elements.period *= 19.3;
    });
    expect(longer).toContain("Period went up from 365 days to 19.3 years.");
    next.elements.period *= 19.3;
    expect(wayOf("Period", response, next)).toBe("up");
    expect(wayOf("Period", next, response)).toBe("down");
  });

  it("asks for a guess about the first number the sentence will name", () => {
    const { response } = JSON.parse(
      readFileSync("public/starting/physics.foundations.gravity.json", "utf8"),
    );
    expect(guessTopic(response, "radius")?.label).toBe("Field strength at the surface");
  });

  it("a page with a before of its own says which comparison is with the last run", () => {
    const market = after("economy.foundations.market", (r) => {
      r.parameters.demand_shift = 1;
      r.after.equilibrium_price = 7.5;
    });
    expect(market).toMatch(
      /New equilibrium price went (up|down) from \S+ to 7\.5 since your last run\.$/,
    );
    const thrown = after("physics.projectile", (r) => (r.parameters.speed = 1));
    expect(thrown).not.toContain("since your last run");
  });

  it("error bars: the sentence has a subject", () => {
    expect(
      after("quant.stats.ols.coverage", (r) => {
        r.n = 500;
        r.counts.find((c: any) => c.method === "classical").coverage = 0.952;
      }),
    ).toMatch(/Usual error bars that held the true slope went up from [\d.]+% to 95\.2%\./);
  });
});
