/**
 * One or two short exam-style questions for each IB page, with a worked answer. The working is
 * done by hand; `tests/api/test_practice_questions.py` runs the page's model on each question and
 * compares, and `practice.test.ts` works through every printed step.
 */
import type { ModelResponse } from "@/lib/api/client";
import questions from "./questions.json";

export interface Step {
  say: string;
  /** Arithmetic a student can type into a calculator. */
  calc: string;
  gives: number;
  unit: string;
}
export interface Question {
  id: string;
  model: string;
  /** The case of the page it belongs to, as paths into the response. */
  when?: Readonly<Record<string, string>>;
  ask: string;
  unit: string;
  answer: number;
  steps: readonly Step[];
  /** The question asks for a size, or textbooks differ about the sign: either sign is right. */
  size?: boolean;
  /** The most common mistake: its answer, and what to say to someone who gives it. */
  slip?: { calc: string; value: number; says: string };
  /** The settings that describe the question, and the number of the model's answer it asks for. */
  check: { run: unknown; read: string; scale?: number };
}

export const QUESTIONS = questions as unknown as readonly Question[];

const at = (r: unknown, path: string) =>
  path
    .split(".")
    .reduce<unknown>((v, key) => (v as Record<string, unknown> | null | undefined)?.[key], r);

/** The questions of this run's page: those of the case on screen, or all where none fits it. */
export function questionsFor(r: ModelResponse): readonly Question[] {
  const page = QUESTIONS.filter((q) => q.model === r.model.id);
  const fits = page.filter((q) =>
    Object.entries(q.when ?? {}).every(([path, value]) => at(r, path) === value),
  );
  return fits.length > 0 ? fits : page;
}

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** A typed answer as a number: "7.67", "−0.8", "7,670", "7.67e3", "7.67 × 10^3" or "7.67x10³". */
export function readAnswer(text: string): number | null {
  const plain = text
    .trim()
    .replace(/[−–]/g, "-")
    .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) =>
      ["^", ...[...s].map((c) => (c === "⁻" ? "-" : RAISED.indexOf(c)))].join(""),
    )
    .replace(/^([-+]?)\s*[$£]\s*/, "$1")
    .replace(/\s*[×x*]\s*10\s*(\^\s*|(?=[-+]))/i, "e")
    .replace(
      /^([-+]?\d{1,3})((?:,\d{3})+)(?!\d)/,
      (_, a: string, b: string) => a + b.replaceAll(",", ""),
    )
    .replace(/\s*%$/, "");
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(plain) ? Number(plain) : null;
}

export interface Mark {
  right: boolean;
  says: string;
}

const near = (a: number, b: number, share: number) =>
  Math.abs(a - b) <= share * Math.abs(b) * (1 + 1e-9);

/** Marks an answer: right within 1%, and otherwise the most useful thing to say about it. */
export function mark(q: Question, given: number): Mark {
  const same = (value: number, share = 0.01) =>
    near(given, value, share) || (!!q.size && near(-given, value, share));
  if (same(q.answer)) return { right: true, says: "Right." };
  const wrong = (says: string): Mark => ({ right: false, says });
  if (q.slip && same(q.slip.value)) return wrong(`Not quite. ${q.slip.says}`);
  if (near(-given, q.answer, 0.01)) return wrong("The size is right, but check the sign.");
  if (given !== 0) {
    const tens = Math.log10(Math.abs(given / q.answer));
    const power = Math.round(tens);
    if (power !== 0 && Math.abs(power) <= 12 && same(q.answer * 10 ** power))
      return wrong("The digits are right, but the decimal point is not. Check the units.");
  }
  if (same(q.answer, 0.05))
    return wrong("Close, but more than 1% out. Did you round in the middle of your working?");
  return wrong("Not yet. Try again, or look at the working.");
}
