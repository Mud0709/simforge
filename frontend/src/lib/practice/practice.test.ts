import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { evaluate } from "@/lib/worked/arithmetic";
import { QUESTIONS, type Question, mark, questionsFor, readAnswer } from "./index";

/** Whether `shown` is `value` rounded to the figures it is written with (at least three). */
function rounded(value: number, shown: number) {
  const figures = String(Math.abs(shown)).replace(/^0\.0*|\.|(?<!\..*)0+$/g, "").length;
  return (
    Math.abs(value - shown) <=
    0.5000001 * 10 ** (Math.ceil(Math.log10(Math.abs(value))) - Math.max(3, figures))
  );
}

describe("the worked answers", () => {
  it.each(QUESTIONS.map((q) => [q.id, q] as const))("%s: every step works out", (_, q) => {
    for (const s of q.steps)
      expect(rounded(evaluate(s.calc), s.gives), `${s.calc} = ${s.gives}`).toBe(true);
    expect(q.steps.at(-1)).toMatchObject({ gives: q.answer, unit: q.unit });
    if (q.slip) expect(rounded(evaluate(q.slip.calc), q.slip.value), q.slip.calc).toBe(true);
  });
});

const block = QUESTIONS.find((q) => q.id === "third-harmonic")!;
const ped = QUESTIONS.find((q) => q.id === "ped")!;
const car = QUESTIONS.find((q) => q.id === "braking-car")!;
const named = (id: string) => QUESTIONS.find((q) => q.id === id)!;

describe("mark", () => {
  it.each<[Question, number, boolean, RegExp]>([
    [block, 450, true, /^Right/],
    [block, 453, true, /^Right/],
    [block, 150, false, /first harmonic/],
    [block, 465, false, /round/],
    [block, 0.45, false, /decimal point/],
    [block, 700, false, /^Not yet/],
    [block, 0, false, /^Not yet/],
    [car, -60, false, /sign/],
    [ped, 0.8, true, /^Right/],
    [ped, -0.8, true, /^Right/],
    [ped, -1.25, false, /upside down/],
    // Bottles: 500 + 2.326 × 4 = 509.3. With 5% (1.645) it is 506.6, with two tails (2.576) 510.3.
    [named("inverse-mean"), 509.3, true, /^Right/],
    [named("inverse-mean"), 509, true, /^Right/],
    [named("inverse-mean"), 506.6, false, /^Close/],
    [named("inverse-mean"), 510.3, false, /^Close/],
    [named("inverse-mean"), 510, false, /^Close/],
    [named("inverse-value"), 176, true, /^Right/],
    [named("inverse-value"), 177.3, false, /^Close/],
    // An ambulance that drives away: 600 × (340 − 25) ÷ 340 = 556 is the formula for a moving ear.
    [named("ambulance"), 558.9, true, /^Right/],
    [named("ambulance"), 556, false, /^Close/],
    [named("neutrons-in-gold"), 119, false, /^Close/],
    // Two figures are enough where the answer had to be rounded, and one is not.
    [named("pendulum-period"), 1.55, true, /^Right\.$/],
    [named("pendulum-period"), 1.6, true, /two figures.*1\.55/],
    // 720 ÷ 1.4 is rounded on the way, so 2.857 may be rounded at the end.
    [named("real-growth"), 2.9, true, /two figures/],
    [named("light-in-diamond"), 1.2e8, true, /two figures/],
    // As if the siren moved: 800 × 340 ÷ 310 = 877.
    [named("cyclist"), 877, false, /^Close/],
    [named("pendulum-period"), 1.5, false, /^Close/],
    [named("pendulum-period"), 2, false, /^Not yet/],
    [named("points-out-of-step"), 140, false, /^Close/], // exactly 135: nothing to round
  ])("%# marks %o %s", (q, given, right, says) => {
    const got = mark(q, given);
    expect(got.right).toBe(right);
    expect(got.says).toMatch(says);
  });
});

describe("no common mistake is marked right", () => {
  it.each(QUESTIONS.filter((q) => q.slip).map((q) => [q.id, q] as const))("%s", (_, q) => {
    expect(mark(q, q.answer).right).toBe(true);
    expect(mark(q, q.slip!.value).right).toBe(false);
  });
});

describe("readAnswer", () => {
  it.each([
    ["7.67", 7.67],
    [" −0.8 ", -0.8],
    ["7,670", 7670],
    ["7.67e3", 7670],
    ["7.67 × 10^3", 7670],
    ["7.67x10³", 7670],
    ["5.78 × 10⁻²", 0.0578],
    ["$400", 400],
    ["39.2%", 39.2],
    [".3", 0.3],
    ["$7,670", 7670],
    ["£1,200.50", 1200.5],
    ["−$5", -5],
    ["-£2,100", -2100],
  ])("%s", (text, value) => expect(readAnswer(text, "%")).toBeCloseTo(value, 10));

  it.each([
    ["9/20", 0.45],
    ["45%", 0.45],
    ["45 %", 0.45],
    ["−3 / 4", -0.75],
    ["0.45", 0.45],
  ])("%s, where the answer has no unit", (text, value) =>
    expect(readAnswer(text, "")).toBeCloseTo(value, 10),
  );
  it.each(["1/0", "9/", "/20", "1/2/3", "a/b"])("can't read %s", (text) =>
    expect(readAnswer(text, "")).toBeNull(),
  );
  it("reads no fraction where a unit follows", () => {
    expect(readAnswer("60/4", "m")).toBeNull();
  });

  it.each(["", "abc", "5 × 100", "7,67", "1.2.3", "5 m", "NaN", "Infinity"])(
    "can't read %s",
    (text) => expect(readAnswer(text, "m")).toBeNull(),
  );
});

describe("questionsFor", () => {
  const run = (id: string, more: object) =>
    ({ model: { id }, ...more }) as unknown as ModelResponse;
  it("picks the case on screen", () => {
    const ids = (kind: string) =>
      questionsFor(run("physics.foundations.shm", { setup: { kind } })).map((q) => q.id);
    expect(ids("spring")).toEqual(["spring-period"]);
    expect(ids("pendulum")).toEqual(["pendulum-period"]);
  });
  it("is empty for a page with none", () => {
    expect(questionsFor(run("physics.projectile", {}))).toEqual([]);
  });
});
