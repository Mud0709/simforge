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
      "You changed launch angle from 45° to 30°. Range went down from 34.1 m to 30.2 m.",
    );
  });

  it("does not credit one setting when two changed", () => {
    expect(changeSentence(run(45, 34), run(30, 60, 30), FIELDS)).toContain("2 things at once");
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
const texts = (m: ReturnType<typeof pathMarks>) => m.annotations.map((a) => a.text);

describe("the labels on a flight's graphs", () => {
  it("marks the highest point and the range on the path, with the reported values", () => {
    const m = pathMarks(FLIGHT);
    expect(texts(m)).toEqual(["<b>Maximum height 5.02 m</b>", "<b>Range 21 m</b>"]);
    expect(m.annotations[0]).toMatchObject({ x: 10, y: 5.02 });
    expect(m.annotations[1]).toMatchObject({ x: 21, y: 0 });
  });

  it("marks the time of flight, not the range, on height against time", () => {
    const m = heightMarks(FLIGHT);
    expect(texts(m)).toEqual(["<b>Maximum height 5.02 m</b>", "<b>Lands at 2.1 s</b>"]);
    expect(m.annotations[0]).toMatchObject({ x: 1 });
    expect(m.annotations[1]).toMatchObject({ x: 2.1, y: 0 });
  });

  it("marks no peak on a flight that only falls", () => {
    const m = pathMarks({ ...FLIGHT, y: [5, 3, 0], maxHeight: 5 });
    expect(texts(m)).toEqual(["<b>Range 21 m</b>"]);
    expect(m.shapes).toHaveLength(0);
  });
});

describe("following the picture", () => {
  it("reads the clock against time, and the body's own sample on a path", () => {
    const head = { index: 1, tau: 1.4, ended: false };
    expect(followTime(head)).toEqual({ x: 1.4 });
    expect(followPath(FLIGHT.t, FLIGHT.x, FLIGHT.y)(head)).toEqual({ x: 10, y: 5 });
  });
});
