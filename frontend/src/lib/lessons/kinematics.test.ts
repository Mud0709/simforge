import type { FoundationsKinematicsResponse } from "@/lib/api/client";
import { validateField } from "@/lib/fields";
import { KINEMATICS_FIELDS, type KinematicsKind } from "@/lib/foundations/kinematics/fields";
import { KINEMATICS_LESSONS } from "./kinematics";
import { type LessonStep, progress } from "./types";

type Run = FoundationsKinematicsResponse;

/** The school formulas, written here on their own: what any correct run must give. */
function run(kind: KinematicsKind, values: Record<string, number>): Run {
  const setup = { kind, ...values };
  if (kind === "line") {
    const { u, a, duration: t } = values as { u: number; a: number; duration: number };
    return { setup, line: { v_end: u + a * t, s_end: u * t + (a * t * t) / 2 } } as unknown as Run;
  }
  const { speed, angle_deg, g, height } = values as Record<string, number>;
  const angle = (angle_deg! * Math.PI) / 180;
  const uy = speed! * Math.sin(angle);
  const time = (uy + Math.sqrt(uy * uy + 2 * g! * height!)) / g!;
  return {
    setup,
    projectile: { time_of_flight: time, range: speed! * Math.cos(angle) * time },
  } as unknown as Run;
}

const numbers = (step: LessonStep<Run>) =>
  Object.fromEntries(Object.entries(step.settings).map(([k, v]) => [k, Number(v)]));

/** What a visitor who follows each step would set, and what the reply must then contain. */
const ANSWERS: Record<KinematicsKind, [number, string][]> = {
  line: [
    [-3, "Minus means left"],
    [2, "grows by 2 m/s every second, so after 5 s it is 10 m/s"], // 0 + 2 × 5
    [2, "is 0 at 2 s"], // 4 − 2 × 2
    [0, "goes flat"],
    [4, "= 14 m/s"], // 2 + 3 × 4
  ],
  projectile: [
    [90, "no sideways velocity"],
    [70, "3.83 s"], // 2 × 20 sin 70° ÷ 9.81
    [1.62, "17.5 s"], // 2 × 20 sin 45° ÷ 1.62
    [20, "2.02 s"], // √(2 × 20 ÷ 9.81), as before
  ],
};

describe.each(["line", "projectile"] as const)("the %s lesson", (kind) => {
  const { steps } = KINEMATICS_LESSONS[kind];
  const cases = steps.map((step, i) => [step.title, step, ...ANSWERS[kind][i]!] as const);

  it.each(cases)(
    "%s: starts valid, and answers only the change it asks for",
    (_, step, to, says) => {
      for (const f of KINEMATICS_FIELDS[kind])
        expect(validateField(f, step.settings[f.name] ?? "")).toBeNull();
      const start = numbers(step);
      expect(progress(step, run(kind, start).setup, run(kind, start))).toEqual({ at: "start" });

      const asked = run(kind, { ...start, [step.change]: to });
      const answer = progress(step, asked.setup, asked);
      expect(answer.at).toBe("answered");
      expect(answer.at === "answered" && answer.reply).toContain(says);

      const other = Object.keys(start).find((k) => k !== step.change)!;
      const both = run(kind, { ...start, [step.change]: to, [other]: start[other]! + 1 });
      expect(progress(step, both.setup, both)).toEqual({ at: "elsewhere" });
    },
  );

  it("quotes numbers the formulas give", () => {
    if (kind === "line") {
      expect(run(kind, numbers(steps[0]!)).line!.s_end).toBe(15);
      expect(run(kind, numbers(steps[4]!)).line!.v_end).toBe(5);
    } else {
      const flat = run(kind, numbers(steps[1]!)).projectile!;
      expect(flat.time_of_flight.toFixed(2)).toBe("2.88");
      expect(flat.range.toFixed(1)).toBe("40.8");
      expect(run(kind, numbers(steps[3]!)).projectile!.time_of_flight.toFixed(2)).toBe("2.02");
    }
  });
});
