/**
 * Targets: something to make happen on a page, which the page then checks against the run on
 * screen. They are data (`targets.json`), each with one solution that
 * `backend/tests/api/test_targets.py` runs through its model.
 */
import type { ModelResponse } from "@/lib/api/client";
import { inputFields } from "@/lib/reference/compare";
import { PAGES } from "@/lib/runs/pages";
import { readingText } from "@/lib/workspace/readings";
import targets from "./targets.json";

export interface Goal {
  /** Paths into the response; several are multiplied together (power = V × I). */
  read: readonly string[];
  label: string;
  unit: string;
  /** Either a value to come within some distance of, or a limit. */
  value?: number;
  within?: number;
  least?: number;
  most?: number;
  /** What a result below or above the goal is, in words. */
  under?: string;
  over?: string;
  /** A distance along the ground, marked with a flag in the picture. */
  flag?: boolean;
}

export interface Target {
  id: string;
  model: string;
  /** The case of the page it belongs to, as paths into the response. */
  when?: Readonly<Record<string, string>>;
  say: string;
  /** Settings that must stay as they are, named as a run record names them, and that in words. */
  keep?: Readonly<Record<string, number | string>>;
  rule?: string;
  goals: readonly Goal[];
}

export const TARGETS = targets as unknown as readonly Target[];

const at = (r: unknown, path: string) =>
  path
    .split(".")
    .reduce<unknown>((v, key) => (v as Record<string, unknown> | null | undefined)?.[key], r);

export const targetsFor = (r: ModelResponse): readonly Target[] =>
  TARGETS.filter(
    (t) =>
      t.model === r.model.id &&
      Object.entries(t.when ?? {}).every(([path, value]) => at(r, path) === value),
  );

const money = (v: number) =>
  `$${v.toLocaleString("en", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const say = (value: number, unit: string) =>
  unit === "$" ? money(value) : readingText({ label: "", value, unit });

/** What is wrong with one result, or null when it meets the goal. */
function miss(r: ModelResponse, goal: Goal): string | null {
  const values = goal.read.map((path) => at(r, path));
  if (!values.every((v) => typeof v === "number"))
    return `there is no ${goal.label.replace(/^the /, "")}`;
  const value = values.reduce((a, b) => a * b, 1);
  const is = `${goal.label} is ${say(value, goal.unit)}`;
  if (goal.value !== undefined) {
    const off = value - goal.value;
    if (Math.abs(off) <= goal.within!) return null;
    return `${is}, ${say(Math.abs(off), goal.unit)} ${off < 0 ? goal.under : goal.over}`;
  }
  if (goal.least !== undefined && value < goal.least) return `${is}, which is ${goal.under}`;
  if (goal.most !== undefined && value > goal.most) return `${is}, which is ${goal.over}`;
  return null;
}

export interface Verdict {
  hit: boolean;
  says: string;
}

/** Whether this run reaches the target, and if not, by how much it misses. */
export function judge(target: Target, r: ModelResponse): Verdict {
  const inputs = inputFields(r);
  const kept = Object.entries(target.keep ?? {}).every(([path, value]) => inputs[path] === value);
  const misses = target.goals.map((goal) => miss(r, goal)).filter((m) => m !== null);
  if (misses.length > 0) return { hit: false, says: `Not yet: ${misses.join(", and ")}.` };
  if (!kept) return { hit: false, says: `That gets there, but by another way: ${target.rule}.` };
  return { hit: true, says: "You hit it." };
}

/** Where the flag stands for this target, in metres from the launcher. */
export const flagOf = (target: Target | null): number | null =>
  target?.goals.find((g) => g.flag)?.value ?? null;

/** A link to the page with this target chosen. It leaves out the settings, which may give it away. */
export const targetPath = (t: Target) =>
  `${(PAGES as Record<string, string>)[t.model]}?target=${t.id}`;
