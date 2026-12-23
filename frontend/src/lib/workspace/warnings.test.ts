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

  it("says that a rule, not the collisions, stopped jammed discs", () => {
    const jammed = (n: number) =>
      runWarnings(run("physics.collisions.discs", { jam_events: n, stopped_reason: "duration" }));
    expect(jammed(0)).toEqual([]);
    expect(jammed(1)[0]).toMatch(/^Discs jammed against a wall\. A simple rule/);
    expect(jammed(3)[0]).toContain("3 times");
    expect(
      runWarnings(
        run("physics.collisions.discs", { jam_events: 100, stopped_reason: "jam_cap" }),
      )[0],
    ).toContain("limit of 100 jams");
  });

  it("says beside the chart what is odd about a data file, and counts what it leaves out", () => {
    const column = (name: string, ...notes: string[]) => ({ name, notes });
    const columns = [
      column("a;b", "Is the delimiter really comma?"),
      column("fine"),
      column("c", "n1", "n2", "n3"),
    ];
    expect(runWarnings(run("quant.dataset_profile", { columns }))).toEqual([
      "a;b: Is the delimiter really comma?",
      "c: n1",
      "c: n2",
      '1 more under "Things to check" in the full results.',
    ]);
    expect(runWarnings(run("quant.dataset_profile", { columns: [column("fine")] }))).toEqual([]);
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
