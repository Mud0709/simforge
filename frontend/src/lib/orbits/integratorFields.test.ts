import { validateField } from "@/lib/fields";
import {
  INTEGRATOR_FIELDS,
  parseStepsPerOrbit,
  toIntegratorFormValues,
  toIntegratorRequest,
} from "./integratorFields";

/*
 * Roadmap 4.4, slice 3 (red until implemented). Every bound and default below is copied by hand
 * from OrbitIntegratorRequest in backend/src/simforge/physics/orbits/integrator_schemas.py
 * (lines 50-72: m1, m2 ge 1 le 1e31; x0, y0 +-1e14; vx0, vy0 +-1e6; orbits ge 1 le 200, default
 * 20; steps_per_orbit items ge 8 le 20000, 1 to 4 values, no duplicates), never read back from
 * the generated contract. The defaults of the orbit fields are the 4.3 earth_sun preset.
 */
// [name, default, min, max, integer]
const EXPECTED: [string, number, number, number, boolean][] = [
  ["m1", 1.988409870698051e30, 1, 1e31, false],
  ["m2", 5.9722e24, 1, 1e31, false],
  ["x0", 147099733358.89624, -1e14, 1e14, false],
  ["y0", 0, -1e14, 1e14, false],
  ["vx0", 0, -1e6, 1e6, false],
  ["vy0", 30286.35009294769, -1e6, 1e6, false],
  ["orbits", 20, 1, 200, true],
];

describe("INTEGRATOR_FIELDS", () => {
  it("has the six orbit fields and the number of orbits, in this order", () => {
    expect(INTEGRATOR_FIELDS.map((f) => f.name)).toEqual(EXPECTED.map((e) => e[0]));
  });

  it.each(EXPECTED)("%s: default and bounds equal the backend's", (name, def, min, max, whole) => {
    const f = INTEGRATOR_FIELDS.find((x) => x.name === name)!;
    expect(f.default).toBe(def);
    expect(f.min).toBe(min);
    expect(f.max).toBe(max);
    expect(f.integer === true).toBe(whole);
    expect(f.label.length).toBeGreaterThan(0);
  });

  it("the orbit count is validated as a whole number between 1 and 200", () => {
    const orbits = INTEGRATOR_FIELDS.find((x) => x.name === "orbits")!;
    expect(validateField(orbits, "20")).toBeNull();
    expect(validateField(orbits, "200")).toBeNull();
    expect(validateField(orbits, "0")).not.toBeNull();
    expect(validateField(orbits, "201")).not.toBeNull();
    expect(validateField(orbits, "2.5")).not.toBeNull();
  });
});

describe("toIntegratorFormValues", () => {
  it("an empty request gives the contract's defaults as text", () => {
    expect(toIntegratorFormValues({})).toEqual({
      m1: "1.988409870698051e+30",
      m2: "5.9722e+24",
      x0: "147099733358.89624",
      y0: "0",
      vx0: "0",
      vy0: "30286.35009294769",
      orbits: "20",
    });
  });

  it("takes the numbers a request has and ignores the lists and flags", () => {
    const v = toIntegratorFormValues({
      m1: 3e30,
      vy0: 25000,
      orbits: 7,
      steps_per_orbit: [12, 34],
      methods: ["rk4"],
      save_experiment: false,
    });
    expect(v.m1).toBe("3e+30");
    expect(v.vy0).toBe("25000");
    expect(v.orbits).toBe("7");
    expect(v.m2).toBe("5.9722e+24"); // not given: the default
    expect(Object.keys(v).sort()).toEqual(["m1", "m2", "orbits", "vx0", "vy0", "x0", "y0"]);
  });
});

describe("parseStepsPerOrbit", () => {
  it("parses a comma list into whole numbers, in the order typed", () => {
    expect(parseStepsPerOrbit("100, 1000")).toEqual({ ok: true, values: [100, 1000] });
    expect(parseStepsPerOrbit("1000,100,8,20000")).toEqual({
      ok: true,
      values: [1000, 100, 8, 20000],
    });
    expect(parseStepsPerOrbit("  50  ")).toEqual({ ok: true, values: [50] });
  });

  it("accepts the bounds themselves: 8 and 20000", () => {
    expect(parseStepsPerOrbit("8, 20000")).toEqual({ ok: true, values: [8, 20000] });
  });

  it.each([
    ["", "nothing typed"],
    ["7", "below 8"],
    ["100, 7", "below 8"],
    ["0, 100", "zero"],
    ["-100, 100", "negative"],
    ["20001", "above 20000"],
    ["100.5", "not a whole number"],
    ["abc", "not a number"],
    ["100, NaN", "not finite"],
    ["100, Infinity", "not finite"],
    ["10, 20, 30, 40, 50", "five values (at most 4)"],
    ["100, 100", "a duplicate"],
    ["100, 200, 100", "a duplicate"],
  ])("rejects %j (%s) with a message", (raw) => {
    const r = parseStepsPerOrbit(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
  });

  it("names the duplicate problem and the range problem in the message", () => {
    const dup = parseStepsPerOrbit("100, 100");
    expect(!dup.ok && dup.error).toMatch(/duplicate/i);
    const low = parseStepsPerOrbit("7, 100");
    expect(!low.ok && low.error).toMatch(/8/);
    const high = parseStepsPerOrbit("20001");
    expect(!high.ok && high.error).toMatch(/20000|20,000/);
  });
});

describe("toIntegratorRequest", () => {
  it("builds the request: numbers from the text, the steps and methods as given", () => {
    const values = toIntegratorFormValues({ m2: 2e30, vy0: 25000, orbits: 7 });
    const r = toIntegratorRequest(values, [12, 34], ["rk4", "velocity_verlet"]);
    expect(r).toMatchObject({
      m1: 1.988409870698051e30,
      m2: 2e30,
      x0: 147099733358.89624,
      y0: 0,
      vx0: 0,
      vy0: 25000,
      orbits: 7,
      steps_per_orbit: [12, 34],
      methods: ["rk4", "velocity_verlet"],
    });
    // Numbers, not text (JSON would send "7" as a string, which the server's strict schema refuses).
    expect(typeof r.orbits).toBe("number");
    expect(typeof r.m1).toBe("number");
  });
});
