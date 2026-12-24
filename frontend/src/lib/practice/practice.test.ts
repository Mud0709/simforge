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
  ])("%# marks %o %s", (q, given, right, says) => {
    const got = mark(q, given);
    expect(got.right).toBe(right);
    expect(got.says).toMatch(says);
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
  ])("%s", (text, value) => expect(readAnswer(text)).toBeCloseTo(value, 10));

  it.each(["", "abc", "5 × 100", "7,67", "1.2.3", "5 m", "NaN", "Infinity"])(
    "can't read %s",
    (text) => expect(readAnswer(text)).toBeNull(),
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
