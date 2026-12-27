import { readFileSync } from "node:fs";
import type { ProjectileResponse } from "@/lib/api/client";
import type { NumericFieldSpec } from "@/lib/fields";
import { followPath, followTime } from "./follow";
import { heightMarks, pathMarks } from "./flightMarks";
import { changeSentence, readingText, readings } from "./readings";
import { sliderRange } from "./slider";

const field = (over: Partial<NumericFieldSpec>): NumericFieldSpec =>
  ({
    name: "speed",
    label: "Initial speed",
    unit: "m/s",
    default: 20,
    ...over,
  }) as NumericFieldSpec;

describe("sliderRange", () => {
  it("covers a useful range, not all the API accepts", () => {
    // 2.5 x 20 = 50, already 5 x 10; a hundredth of it, 0.5, is the step.
    expect(sliderRange(field({ min: 0, max: 10_000 }))).toEqual({ min: 0, max: 50, step: 0.5 });
  });

  it("uses the field's own limits when they are close to the default", () => {
    // 90 is under 8 x 45, so the whole range is offered; 90 / 100 rounds up to 1.
    expect(sliderRange(field({ default: 45, min: 0, max: 90 }))).toEqual({
      min: 0,
      max: 90,
      step: 1,
    });
  });

  it("never rests on a value the field refuses", () => {
    const r = sliderRange(field({ default: 1, exclusiveMin: 0 }))!;
    expect(r.min).toBeGreaterThan(0);
    expect(r.min).toBe(r.step);
  });

  it("gives whole steps to whole numbers", () => {
    expect(sliderRange(field({ default: 40, min: 2, max: 400, integer: true }))!.step % 1).toBe(0);
  });

  it("gives solver settings and seeds no slider, and lets a field choose", () => {
    expect(sliderRange(field({ name: "rtol", default: 1e-9 }))).toBeNull();
    expect(sliderRange(field({ name: "seed", default: 12345 }))).toBeNull();
    const own = { min: 1, max: 2, step: 0.1 };
    expect(sliderRange(field({ slider: own }))).toEqual(own);
  });

  it("does not depend on the last digit of a logarithm (server and browser must agree)", () => {
    // 2.5 x 2e24 = 5e24 exactly: one unit in the last place must not move it to 1e25.
    const at = (d: number) => sliderRange(field({ default: d, min: 0 }));
    expect(at(2e24)).toEqual(at(2e24 * (1 + Number.EPSILON)));
    expect(at(2e24)!.max).toBe(5e24);
  });
});

const run = (angle: number, range: number, speed = 20) =>
  ({
    model: { id: "physics.projectile", version: "1.1.0" },
    parameters: { launch_angle_deg: angle, initial_speed: speed },
    solver: { method: "DOP853", rtol: 1e-9, atol: 1e-9 },
    analytical: { range, flight_time: 2, max_height: 5, impact_speed: 18 },
    series: { t: [0, 1, 2] },
  }) as unknown as ProjectileResponse;
const FIELDS = [
  field({ name: "initial_speed" }),
  field({ name: "launch_angle_deg", label: "Launch angle", unit: "°" }),
];

describe("readings and the sentence about the last change", () => {
  it("rounds to three figures and writes large and tiny numbers as powers of ten", () => {
    expect(readingText({ label: "", value: 34.0834, unit: "m" })).toBe("34.1 m");
    expect(readingText({ label: "", value: 1.471e11, unit: "m" })).toBe("1.47 × 10¹¹ m");
    expect(readingText({ label: "", value: -2.4e-6, unit: "m" })).toBe("−2.40 × 10⁻⁶ m");
  });

  it("puts the headline number first", () => {
    expect(readings(run(45, 34))!.items[0]).toMatchObject({ label: "Range", value: 34 });
  });

  it("names the one setting that changed and what it did", () => {
    expect(changeSentence(run(45, 34.0834), run(30, 30.2), FIELDS)).toBe(
      "You changed launch angle from 45° to 30°. The throw didn't go as far: 30.2 m instead of 34.1 m.",
    );
  });

  it("does not credit one setting when two changed", () => {
    expect(changeSentence(run(45, 34), run(30, 60, 30), FIELDS)).toBe(
      "You changed launch angle and initial speed together. The throw went further: 60 m instead of 34 m.",
    );
    // Without a name for one of them, or with more of them, it says why it can't tell.
    expect(changeSentence(run(45, 34), run(30, 60, 30), FIELDS.slice(0, 1))).toContain(
      "2 things at once",
    );
  });

  it("keeps symbols such as MPC and proper names, and leaves unit descriptions out", () => {
    const at = (c: number) =>
      ({ ...run(45, 34), parameters: { mpc: c } }) as unknown as ProjectileResponse;
    const mpc = field({ name: "mpc", label: "MPC c", unit: "of disposable income" });
    expect(changeSentence(at(0.8), at(0.0005), [mpc])).toContain(
      "You changed MPC c from 0.8 to 5 × 10⁻⁴.",
    );
    const slope = field({ name: "mpc", label: "Phillips slope κ", unit: "dimensionless" });
    expect(changeSentence(at(1), at(2), [slope])).toContain("Phillips slope κ from 1 to 2.");
  });

  it("shows more digits when three hide the change, and says 'stayed' only for equal values", () => {
    expect(changeSentence(run(45, 34.0834), run(46, 34.0934), FIELDS)).toContain(
      "went further: 34.09 m instead of 34.08 m",
    );
    expect(changeSentence(run(45, 34), run(46, 34), FIELDS)).toContain(
      "The throw went just as far: 34 m",
    );
    expect(changeSentence(run(45, 34), run(46, 34 + 1e-9), FIELDS)).toContain("just as far: 34 m");
  });

  it("counts two edits inside one list, and a new seed, as changes of their own", () => {
    const decay = (n0: number, seed: number, half: number) =>
      ({ ...run(45, half), parameters: { list: [{ a: n0, b: seed }] } }) as ProjectileResponse;
    expect(changeSentence(decay(1, 1, 5), decay(2, 2, 6), FIELDS)).toContain("2 things at once");
    const seeded = (angle: number, seed: number) =>
      ({ ...run(angle, 34), parameters: { launch_angle_deg: angle, seed } }) as ProjectileResponse;
    expect(changeSentence(seeded(45, 1), seeded(30, 2), FIELDS)).toContain("2 things at once");
  });

  it("takes the edits to one shock as one change, and says them", () => {
    const shocks = (...list: [string, number, number][]) =>
      ({
        ...run(45, 34),
        model: { id: "economy.ad_as" },
        parameters: {},
        horizon: 40,
        shocks: list.map(([kind, size, persistence]) => ({
          kind,
          profile: { size, start_period: 5, persistence },
        })),
        summary: {},
      }) as unknown as ProjectileResponse;
    const from = shocks(["monetary", 5, 1]);
    const said = (to: ProjectileResponse, was = from) => changeSentence(was, to, []);
    expect(said(shocks(["cost_push", 5, 0.5]))).toMatch(
      /^You changed the shock: its kind to cost-push and its persistence to 0\.5\./,
    );
    expect(said(shocks(["lump_sum_tax", -10, 0]))).toMatch(
      /^You changed the shock: its kind to lump-sum tax, its size to −10 and its persistence to 0\./,
    );
    const two = shocks(["demand", 5, 1], ["fiscal", 5, 1]);
    expect(said(shocks(["demand", 5, 1], ["monetary", 3, 1]), two)).toMatch(
      /^You changed shock 2:/,
    );
    expect(said(shocks(["fiscal", 4, 1], ["monetary", 3, 1]), two)).toContain("things at once");
  });

  it("talks about the throw through air once there is air", () => {
    const thrown = (drag_coefficient: number, drag_range: number | null) =>
      ({
        ...run(45, 34),
        model: { id: "physics.foundations.kinematics" },
        setup: { kind: "projectile", drag_coefficient },
        line: null,
        projectile: { range: 40.8, drag_range, drag_time_of_flight: 2, drag_max_height: 6 },
      }) as unknown as ProjectileResponse;
    const drag = field({
      name: "drag_coefficient",
      label: "Drag b, 0 = off (beyond IB)",
      unit: "kg/s",
    });
    expect(changeSentence(thrown(0, null), thrown(0.3, 17.8), [drag])).toBe(
      "You changed drag b from 0 kg/s to 0.3 kg/s. Range went down from 40.8 m to 17.8 m.",
    );
    expect(readings(thrown(0.3, 17.8))!.items.at(-1)).toMatchObject({
      label: "Range with no air",
      value: 40.8,
    });
  });

  it("names a setting whose label is an instruction", () => {
    const at = (supply_shift: number) =>
      ({ ...run(45, 34), parameters: { supply_shift } }) as unknown as ProjectileResponse;
    const f = field({ name: "supply_shift", label: "Shift supply by", unit: "units" });
    expect(changeSentence(at(0), at(300), [f])).toContain(
      "You changed the supply shift from 0 units to 300 units.",
    );
  });

  it("counts a typed data set as one input, wherever a value was added", () => {
    const data = (values: number[], mean: number) =>
      ({
        model: { id: "quant.foundations.descriptive" },
        values,
        scale: 1,
        shift: 0,
        mean,
        median: 2,
        ib: { standard_deviation: 1, iqr: 1 },
      }) as unknown as ProjectileResponse;
    expect(changeSentence(data([1, 2, 3], 2), data([9, 1, 2, 3], 3.75), [])).toBe(
      "You changed the values. Mean went up from 2 to 3.75.",
    );
  });

  it("names a switch, a choice and a list of methods, not only numbers", () => {
    const said = (id: string, change: (r: Record<string, object>) => object) => {
      const file = readFileSync(`public/starting/${id}.json`, "utf8");
      const { response } = JSON.parse(file) as { response: Record<string, object> };
      return changeSentence(
        response as unknown as ProjectileResponse,
        { ...response, ...change(response) } as unknown as ProjectileResponse,
        [],
      );
    };
    expect(
      said("economy.foundations.intervention", (r) => {
        const { intervention } = r.parameters as { intervention: object };
        return {
          parameters: { ...r.parameters, intervention: { ...intervention, levied_on: "buyers" } },
        };
      }),
    ).toMatch(/^You changed the side that pays the tax from sellers to buyers\. /);
    expect(
      said("physics.orbits.integrators", () => ({ methods: ["rk4", "velocity_verlet"] })),
    ).toMatch(/^You took out Euler, symplectic Euler \(methods\)\. /);
    expect(said("physics.collisions.discs", () => ({ jam_rule: "none" }))).toMatch(
      /^Jammed discs now keep bouncing\. /,
    );
  });

  it("names a preset or a switched case instead of counting its settings", () => {
    const two = [run(45, 34), run(30, 60, 30)] as const;
    expect(changeSentence(...two, FIELDS, { preset: "equal shares" })).toBe(
      "You loaded “Equal shares”, a different experiment from the last one.",
    );
    expect(changeSentence(run(45, 34), run(30, 60), FIELDS, { preset: "low" })).toBe(
      "You loaded “Low”. The throw went further: 60 m instead of 34 m.",
    );
    const policy = (kind: string, tax: number | null, cap: number | null, slope = 1) =>
      ({
        ...run(45, 34),
        parameters: { kind, tax, cap, slope },
      }) as unknown as ProjectileResponse;
    const cases = [{ kind: "ceiling", label: "Maximum price" }];
    expect(
      changeSentence(policy("tax", 3, null), policy("ceiling", null, 8), FIELDS, { cases }),
    ).toMatch(/^You switched to “Maximum price”\. /);
    expect(
      changeSentence(policy("tax", 3, null), policy("ceiling", null, 8, 2), FIELDS, { cases }),
    ).toMatch(/^You switched to “Maximum price”, and other settings changed too\. /);
  });

  it("names the option of a switch that has another name than “kind”", () => {
    const thrown = (medium: string) =>
      ({ ...run(45, 34), parameters: { medium } }) as unknown as ProjectileResponse;
    const cases = [{ field: "medium", kind: "vacuum", label: "No air" }];
    expect(changeSentence(thrown("air"), thrown("vacuum"), FIELDS, { cases })).toMatch(
      /^You switched to “No air”\. /,
    );
  });

  it("talks about the number the changed setting is about, or the first one that moved", () => {
    // Impulse 6 N s: over 0.1 s the average force is 60 N, over 0.2 s it is 30 N.
    const crash = (contact_time: number, m1 = 1) =>
      ({
        model: { id: "physics.foundations.collisions" },
        setup: { kind: "collision_1d", m1 },
        contact_time,
        ke_after: 8,
        ke_before: 8,
        impulse_magnitude: 6 * m1,
        pulse: { average_force: (6 * m1) / contact_time },
      }) as unknown as ProjectileResponse;
    const contact = [field({ name: "contact_time", label: "Contact time Δt", unit: "s" })];
    expect(changeSentence(crash(0.1), crash(0.2), contact)).toBe(
      "You changed contact time Δt from 0.1 s to 0.2 s. Average force went down from 60 N to 30 N.",
    );
    expect(changeSentence(crash(0.1), crash(0.1, 2), contact)).toBe(
      "You changed the m1 from 1 to 2. Kinetic energy after stayed at 8 J. Impulse went up from 6 N s to 12 N s.",
    );
  });

  it("gives the typical speed of a gas when its temperature changes", () => {
    // 10 discs of 2 kg with 160 J: ½ · 20 · v² = 160, so v = 4 m/s. Four times the energy: 8 m/s.
    const gas = (temperature: number, ke_end: number) =>
      ({
        model: { id: "physics.kinetic.gas" },
        temperature,
        temperature_measured: temperature,
        z: 1.02,
        ke_end,
        species: [{ count: 10, mass: 2 }],
        species_results: [{ count: 10, mass: 2 }],
      }) as unknown as ProjectileResponse;
    const kelvin = [field({ name: "temperature", label: "Starting temperature T₀", unit: "K" })];
    expect(changeSentence(gas(300, 160), gas(1200, 640), kelvin)).toContain(
      "Typical speed (rms) went up from 4 m/s to 8 m/s.",
    );
  });

  it("shows the new mean once the data are multiplied, and compares it with the old one", () => {
    const data = (scale: number) =>
      ({
        model: { id: "quant.foundations.descriptive" },
        values: [1, 2, 6],
        scale,
        shift: 0,
        mean: 3,
        median: 2,
        ib: { standard_deviation: 2.16, iqr: 5 },
        transformed: { mean: (scale * (1 + 2 + 6)) / 3, median: 2 * scale, iqr: 5 * scale },
      }) as unknown as ProjectileResponse;
    expect(changeSentence(data(1), data(2), [])).toContain("New mean went up from 3 to 6.");
    expect(changeSentence(data(2), data(1), [])).toContain("Mean went down from 6 to 3.");
  });

  it("gives each method the order it reached, and says when none was fitted", () => {
    const study = {
      model: { id: "physics.oscillator.integrators" },
      results: [
        { method: "euler", theoretical_order: 1, fit: { order: 1.013 } },
        { method: "rk4", theoretical_order: 4, fit: null },
      ],
    } as unknown as ProjectileResponse;
    expect(readings(study)!.items.map((i) => [i.label, readingText(i)])).toEqual([
      ["Order of Euler (theory 1)", "1.01"],
      ["Order of RK4 (theory 4)", "no fit"],
    ]);
  });

  it("says so when nothing changed, and when there is nothing to compare with", () => {
    expect(changeSentence(run(45, 34), run(45, 34), FIELDS)).toContain("Same settings");
    expect(changeSentence(null, run(45, 34), FIELDS)).toContain("Now change one setting");
  });
});

// A made-up flight: up to 5 m at x = 10 m (t = 1 s), down at x = 21 m (t = 2.1 s).
const FLIGHT = {
  t: [0, 1, 2],
  x: [0, 10, 20],
  y: [0, 5, 0.4],
  maxHeight: 5.02,
  range: 21,
  flightTime: 2.1,
};
type Dots = { x: number[]; y: number[]; text: string[]; showlegend: boolean };

describe("the dots on a flight's graphs", () => {
  it("marks start, highest point and landing on the path, with the reported values", () => {
    const m = pathMarks(FLIGHT) as unknown as Dots;
    expect(m.text).toEqual(["Start", "Highest point", "Landing"]);
    expect(m.x).toEqual([0, 10, 21]);
    expect(m.y).toEqual([0, 5.02, 0]);
    // Dots only: nothing is written on the graph.
    expect(m).toMatchObject({ mode: "markers", showlegend: false });
  });

  it("marks the same moments on height against time", () => {
    const m = heightMarks(FLIGHT) as unknown as Dots;
    expect(m.x).toEqual([0, 1, 2.1]);
    expect(m.y).toEqual([0, 5.02, 0]);
  });

  it("does not mark the start twice on a flight that only falls", () => {
    const m = pathMarks({ ...FLIGHT, y: [5, 3, 0], maxHeight: 5 }) as unknown as Dots;
    expect(m.text).toEqual(["Start", "Landing"]);
    expect(m.y).toEqual([5, 0]);
  });
});

describe("following the picture", () => {
  it("reads the clock against time, and the body's own sample on a path", () => {
    const head = { index: 1, tau: 1.4, ended: false };
    expect(followTime(head)).toEqual({ x: 1.4 });
    expect(followPath(FLIGHT.t, FLIGHT.x, FLIGHT.y)(head)).toEqual({ x: 10, y: 5 });
  });
});
