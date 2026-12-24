import { describe, expect, it } from "vitest";

import { ATOM_MASSES, ATOM_SIZES, DISTANCES, MASSES, SPEEDS, TIMES, readable, toSi } from "./units";

// Everyday values: the Earth's orbit is about 1 AU at 30 km/s, Halley's farthest point is 35 AU,
// the Moon is 384,400 km away, argon is 40 u.
describe("readable", () => {
  it.each([
    [MASSES, 1.988409870698051e30, 1, "Sun masses"],
    [MASSES, 5.9722e24, 1, "Earth masses"],
    [MASSES, 7.346e22, 0.0123, "Earth masses"],
    [MASSES, 1.898e27, 317.8, "Earth masses"],
    [MASSES, 4.2e5, 420000, "kg"],
    [DISTANCES, 1.495978707e11, 1, "AU"],
    [DISTANCES, 3.844e8, 384400, "km"],
    [DISTANCES, -1.495978707e11, -1, "AU"],
    [DISTANCES, 0, 0, "AU"],
    [SPEEDS, 30286.35, 30.28635, "km/s"],
    [SPEEDS, 12, 12, "m/s"],
    [TIMES, 5560, 1.544, "hours"],
    [TIMES, 27.3 * 86400, 27.3, "days"],
    [TIMES, 365.25 * 86400, 365.25, "days"],
    [TIMES, 75 * 365.25 * 86400, 75, "years"],
    [ATOM_SIZES, 1.88e-10, 0.188, "nm"],
    [ATOM_SIZES, 2.1432e-8, 21.432, "nm"],
    [ATOM_MASSES, 6.63352146325368e-26, 39.948, "u"],
  ])("%#: %s", (units, si, value, unit) => {
    const got = readable(units, si);
    expect(got.unit).toBe(unit);
    expect(Math.abs(got.value - value)).toBeLessThanOrEqual(1e-3 * Math.abs(value));
  });
});

describe("toSi", () => {
  it("converts what was typed without adding digits", () => {
    expect(toSi("0.188", ATOM_SIZES[0]!)).toBe("1.88e-10");
    expect(toSi("20", SPEEDS[1]!)).toBe("20000");
    expect(toSi("2", MASSES[1]!)).toBe("1.19444e+25");
  });
  it("leaves unfinished text alone, so the form can say what is wrong with it", () => {
    for (const text of ["", " ", "-", "1.2.3", "abc"]) expect(toSi(text, SPEEDS[1]!)).toBe(text);
  });
});
