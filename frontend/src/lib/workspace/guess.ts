/**
 * Guess first: before a run, the visitor may say which way a number will go, and the run then
 * says whether it did. The number is the one the change sentence will talk about: the changed
 * setting's own, or the page's headline.
 */
import type { ModelResponse } from "@/lib/api/client";
import { type Reading, inSentence, readingId, readings, sameReading } from "./readings";

export type Way = "up" | "down" | "same";

/** The number to guess about, or null when the page has none that can go up or down. */
export function guessTopic(shown: ModelResponse | null, edited: string | null): Reading | null {
  const r = shown && readings(shown);
  if (!r) return null;
  const about = edited ? r.about?.[edited] : undefined;
  const found = about && [...r.items, ...(r.spoken ?? [])].find((i) => readingId(i) === about);
  const topic = found || r.items[0];
  return topic && typeof topic.value === "number" ? topic : null;
}

/** "the range", "the average force", "κ". */
export function named(topic: Reading): string {
  const label = inSentence(topic.label);
  const name = /^(the|its|how) /i.test(label) ? label : `the ${label}`;
  // "the fit, R²," closes its comma before the sentence goes on.
  return name.includes(", ") ? `${name},` : name;
}

const reading = (r: ModelResponse, id: string) => {
  const all = readings(r);
  return [...(all?.items ?? []), ...(all?.spoken ?? [])].find((i) => readingId(i) === id);
};

/** Which way a number went between two runs, or null when they do not both have it. */
export function wayOf(id: string, previous: ModelResponse, current: ModelResponse): Way | null {
  const [a, b] = [reading(previous, id), reading(current, id)];
  if (!a || !b || a.unit !== b.unit) return null;
  if (typeof a.value !== "number" || typeof b.value !== "number") return null;
  // The change sentence calls two numbers the same at 6 figures, so the guess does too.
  if (sameReading(a, b)) return "same";
  return b.value > a.value ? "up" : "down";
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
