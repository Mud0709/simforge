import type { ModelResponse } from "@/lib/api/client";
import { readingText } from "@/lib/workspace/readings";
import { evaluate, printed } from "./arithmetic";
import { economy } from "./economy";
import { physics } from "./physics";
import { quant } from "./quant";
import type { Formula, Formulas } from "./types";

export const FORMULAS: Formulas = { ...physics, ...economy, ...quant };

export interface WorkedLine {
  finds: string;
  formula: string;
  numbers: string;
  answer: string;
  where?: string;
}

/**
 * A formula with its numbers printed so that they give the printed answer: four figures,
 * one more than the answer, or more where that is not enough. Null when even nine figures don't, so no page shows a sum that fails.
 */
export function workedLine({
  finds,
  formula,
  numbers,
  value,
  unit = "",
  where,
}: Formula): WorkedLine | null {
  const say = (v: number) =>
    unit === "$" || unit === "£"
      ? `${v < 0 ? "−" : ""}${unit}${readingText({ label: "", value: Math.abs(v) }).replace("−", "")}`
      : readingText({ label: "", value: v, unit });
  for (let sig = 4; sig <= 9; sig++) {
    const text = numbers((v) => printed(v, sig));
    const got = evaluate(text);
    // The last bit can round a tie the other way, or leave 1e-17 where the answer is 0.
    const equal = Math.abs(got - value) <= 1e-9 * Math.max(Math.abs(value), 1e-3);
    if (equal || say(got) === say(value))
      return { finds, formula, numbers: text, answer: say(value), where };
  }
  return null;
}

/** The formulas of this run's page with its numbers; empty when the page has none. */
export function worked(r: ModelResponse): WorkedLine[] {
  const formulas = FORMULAS[r.model.id as keyof Formulas] as
    ((r: ModelResponse) => Formula[]) | undefined;
  return (formulas?.(r) ?? []).flatMap((f) => workedLine(f) ?? []);
}
