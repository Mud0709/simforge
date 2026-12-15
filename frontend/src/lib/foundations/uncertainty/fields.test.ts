import { describe, expect, it } from "vitest";

import {
  UNCERTAINTY_FIELDS,
  parsePoints,
  roundResult,
  toUncertaintyForm,
  toUncertaintyRequest,
  visibleFields,
} from "./fields";

describe("roundResult (a common convention, not an IB rule)", () => {
  it("rounds the uncertainty to 1 s.f. and the value to the same place", () => {
    expect(roundResult(50, 2.5)).toEqual(["50", "3"]);
    expect(roundResult(9.81234, 0.0432)).toEqual(["9.81", "0.04"]);
  });
  it("keeps 2 s.f. when the uncertainty starts with 1", () => {
    expect(roundResult(2.3104, 0.1456)).toEqual(["2.31", "0.15"]);
    expect(roundResult(1234, 17)).toEqual(["1234", "17"]);
  });
  it("rounds to tens when the uncertainty is large", () => {
    expect(roundResult(1234, 56)).toEqual(["1230", "60"]);
  });
  it("gives null for a zero or non-finite uncertainty", () => {
    expect(roundResult(1, 0)).toBeNull();
    expect(roundResult(1, Number.NaN)).toBeNull();
  });
});

describe("parsePoints", () => {
  it("reads commas, tabs and spaces, skipping blank lines", () => {
    const { points, errors } = parsePoints("1, 2, 0.1\n\n2\t4\t0.2\n3 6 0.3\n");
    expect(errors).toEqual([]);
    expect(points).toEqual([
      { x: 1, y: 2, delta_y: 0.1 },
      { x: 2, y: 4, delta_y: 0.2 },
      { x: 3, y: 6, delta_y: 0.3 },
    ]);
  });
  it("names the bad line", () => {
    expect(parsePoints("1, 2, 0.1\n2, x, 0.1\n3, 4, 0.1").errors).toEqual([
      "Line 2: write three numbers, x, y and Δy",
    ]);
    expect(parsePoints("1, 2, 0\n2, 3, 1\n3, 4, 1").errors).toEqual([
      "Line 1: Δy must be greater than 0",
    ]);
  });
  it("needs 3 to 50 points", () => {
    expect(parsePoints("1, 2, 1\n2, 3, 1").errors).toEqual(["Use 3 to 50 points (now 2)"]);
  });
});

describe("the propagation form", () => {
  it("takes the contract's defaults", () => {
    const form = toUncertaintyForm({});
    expect(form.operation).toBe("multiply");
    expect(form.values.a).toBe(String(UNCERTAINTY_FIELDS.a.default));
  });
  it("hides b for a power and n otherwise", () => {
    expect(visibleFields("power")).not.toContain("b");
    expect(visibleFields("power")).toContain("exponent");
    expect(visibleFields("add")).not.toContain("exponent");
  });
  it("sends numbers and the chosen operation and shape", () => {
    const form = toUncertaintyForm({ operation: "divide", a: 3, delta_a: 0.2 });
    const req = toUncertaintyRequest({ ...form, error_shape: "uniform" });
    expect(req.operation).toBe("divide");
    expect(req.a).toBe(3);
    expect(req.delta_a).toBe(0.2);
    expect(req.error_shape).toBe("uniform");
  });
});
