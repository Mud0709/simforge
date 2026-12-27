import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { TARGETS, flagOf, judge, targetsFor } from ".";

const starting = (model: string) =>
  (
    JSON.parse(readFileSync(`public/starting/${model}.json`, "utf8")) as {
      response: ModelResponse;
    }
  ).response;
const target = (id: string) => TARGETS.find((t) => t.id === id)!;

/** The page's own run with some numbers changed: only what a target reads matters here. */
function changed(model: string, set: Record<string, unknown>): ModelResponse {
  const run = structuredClone(starting(model)) as unknown as Record<string, unknown>;
  for (const [path, value] of Object.entries(set)) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const at = keys.reduce((o, k) => o[k] as Record<string, unknown>, run);
    at[last] = value;
  }
  return run as unknown as ModelResponse;
}

describe("targets", () => {
  it.each(TARGETS.map((t) => [t.id, t] as const))(
    "%s belongs to its page and starts missed",
    (_, t) => {
      const run = starting(t.model);
      expect(targetsFor(run)).toContain(t);
      expect(judge(t, run).hit).toBe(false);
    },
  );

  it("says by how much a landing misses, and which way", () => {
    const far = changed("physics.projectile", { "analytical.range": 33.1 });
    const short = changed("physics.projectile", { "analytical.range": 28 });
    expect(judge(target("flag"), far).says).toBe("Not yet: the range is 33.1 m, 3.1 m too far.");
    expect(judge(target("flag"), short).says).toBe("Not yet: the range is 28 m, 2 m short.");
  });

  it("counts the edge of the tolerance as a hit and nothing past it", () => {
    const at = (range: number) => judge(target("flag"), changed("physics.projectile", { "analytical.range": range })); // prettier-ignore
    expect(at(30.5).hit).toBe(true);
    expect(at(29.5).hit).toBe(true);
    expect(at(30.51).hit).toBe(false);
  });

  it("refuses a hit that broke the rule", () => {
    const M = "economy.foundations.market";
    const price = { "after.equilibrium_price": 12 };
    const byDemand = changed(M, { ...price, "parameters.demand_shift": 600 });
    const bySupply = changed(M, { ...price, "parameters.supply_shift": -300 });
    expect(judge(target("price-12"), byDemand)).toEqual({
      hit: false,
      says: "That gets there, but by another way: move only supply.",
    });
    expect(judge(target("price-12"), bySupply).hit).toBe(true);
  });

  it("multiplies what it reads: power is voltage times current", () => {
    const run = (v: number, i: number) => changed("physics.foundations.circuits", { "result.terminal_voltage": v, "result.current": i }); // prettier-ignore
    expect(judge(target("most-power"), run(6, 6)).hit).toBe(true);
    expect(judge(target("most-power"), run(10, 2)).says).toBe(
      "Not yet: the power in the resistors is 20 W, which is too little.",
    );
  });

  it("says so when the run has no such number", () => {
    const never = changed("physics.foundations.kinematics", { "line.turnaround_time": null });
    expect(judge(target("turn-at-3"), never).says).toBe("Not yet: there is no turning time.");
  });

  it("writes money as money", () => {
    const run = changed("economy.foundations.market", { "after.equilibrium_price": 10.5 });
    expect(judge(target("price-12"), run).says).toBe(
      "Not yet: the price is $10.50, $1.50 too low.",
    );
  });

  it("plants a flag only where a target has one", () => {
    expect(flagOf(target("flag"))).toBe(30);
    expect(flagOf(target("two-amps"))).toBeNull();
    expect(flagOf(null)).toBeNull();
  });
});
