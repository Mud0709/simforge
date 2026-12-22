import { describe, expect, it } from "vitest";

import type { ModelResponse, ValidationCheck } from "@/lib/api/client";
import { checksWarning, runWarnings } from "./warnings";

const check = (passed: boolean | null, kind = "numerical_diagnostic") =>
  ({ id: "c", label: "c", passed, kind }) as unknown as ValidationCheck;

const run = (id: string, rest: object) =>
  ({ model: { id }, checks: [], notes: [], ...rest }) as unknown as ModelResponse;

describe("what is said beside the numbers", () => {
  it("says nothing when every check passed, or only informs", () => {
    expect(
      checksWarning([check(true), check(null, "informational"), check(null, "statistical_test")]),
    ).toBeNull();
    expect(checksWarning([])).toBeNull();
  });

  it("counts failed checks and checks without a verdict", () => {
    expect(checksWarning([check(false), check(true)])).toMatch(/^1 check failed:/);
    expect(checksWarning([check(false), check(null), check(null)])).toMatch(
      /^1 check failed and 2 checks could not give a verdict:/,
    );
  });

  it("warns of a collapse and of a run that stopped at its limit", () => {
    const [collapse, early] = runWarnings(
      run("physics.collisions.discs", { collapse_flag: true, stopped_reason: "event_cap" }),
    );
    expect(collapse).toContain("inelastic collapse");
    expect(early).toContain("stopped early");
  });

  it("gives the pendulum's notes, which say how far off the small-angle formula is", () => {
    const notes = ["The SHM period is 6.8% shorter."];
    expect(
      runWarnings(run("physics.foundations.shm", { setup: { kind: "pendulum" }, notes })),
    ).toEqual(notes);
    expect(
      runWarnings(run("physics.foundations.shm", { setup: { kind: "spring" }, notes })),
    ).toEqual([]);
  });
});
