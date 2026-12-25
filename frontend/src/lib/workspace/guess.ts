/**
 * Guess first: before a run, the visitor may say which way a number will go, and the run then
 * says whether it did. The number is the one the change sentence will talk about: the changed
 * setting's own, or the page's headline.
 */
import type { ModelResponse } from "@/lib/api/client";
import { type Reading, inSentence, readingId, readings, sameReading } from "./readings";

export type Way = "up" | "down" | "same";

/** A reading as a number: a sum of money is kept as text, such as "−$1,350" or "$830 billion". */
function amount({ value }: Reading): number | null {
  if (typeof value === "number") return value;
  const sum = /^([−-]?)\$([\d.,]*\d)( billion)?$/.exec(value ?? "");
  return sum ? (sum[1] ? -1 : 1) * Number(sum[2]!.replaceAll(",", "")) : null;
}

/** The number to guess about, or null when the page has none that can go up or down. */
export function guessTopic(shown: ModelResponse | null, edited: string | null): Reading | null {
  const r = shown && readings(shown);
  if (!r) return null;
  // The first number the sentence will name, when a setting is about several.
  const about = edited ? [r.about?.[edited] ?? []].flat()[0] : undefined;
  const found = about && [...r.items, ...(r.spoken ?? [])].find((i) => readingId(i) === about);
  const topic = found || r.items[0];
  return topic && amount(topic) !== null ? topic : null;
}

/** "the range", "the average force", "κ". */
export function named(topic: Reading): string {
  const label = inSentence(topic.label);
  const name = /^(the|its|how|this|what) /i.test(label) ? label : `the ${label}`;
  // "the fit, R²," closes its comma before the sentence goes on.
  return name.includes(", ") ? `${name},` : name;
}

const reading = (r: ModelResponse, id: string) => {
  const all = readings(r);
  return [...(all?.items ?? []), ...(all?.spoken ?? [])].find((i) => readingId(i) === id);
};

const dataOf = (r: ModelResponse) => ("dataset" in r ? r.dataset?.sha256 : undefined);

/** Which way a number went between two runs, or null when they don't both have it or their data differ. */
export function wayOf(id: string, previous: ModelResponse, current: ModelResponse): Way | null {
  if (dataOf(previous) !== dataOf(current)) return null;
  const [a, b] = [reading(previous, id), reading(current, id)];
  if (!a || !b) return null;
  if (a.unit !== b.unit)
    return a.si === undefined || b.si === undefined ? null : b.si > a.si ? "up" : "down";
  const [from, to] = [amount(a), amount(b)];
  if (from === null || to === null) return null;
  // The change sentence calls two numbers the same at 6 figures, so the guess does too.
  if (sameReading(a, b)) return "same";
  return to > from ? "up" : "down";
}

export function guessResult(
  guess: Way,
  topic: Reading,
  previous: ModelResponse,
  current: ModelResponse,
): string {
  const way = wayOf(readingId(topic), previous, current);
  const said = `You guessed that ${named(topic)} would ${guess === "same" ? "stay the same" : `go ${guess}`}`;
  if (!way) return `${said}. This run can't be compared with the last one, so nothing was tested.`;
  if (way === guess) return `${said}, and it did.`;
  return `${said}, but it ${way === "same" ? "stayed the same" : `went ${way}`}.`;
}
