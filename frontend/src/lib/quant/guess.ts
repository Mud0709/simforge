import type { SampleId } from "@/lib/api/client";
import type { ChosenDataset } from "./dataset";

/** A column filled in for the reader, and the sentence that says so (or says why none was). */
export type Guess = { name: string; note: string };

/** Names that say a column holds the price itself, as most price files write them. */
const PRICE = /^(price|close|adj\.? ?close|value)$/i;

const listed = (names: string[]) =>
  names.length > 4 ? `${names.slice(0, 4).join(", ")} and more` : names.join(", ");

/** The columns of numbers that are still there after cleaning. */
export const numbersIn = (d: ChosenDataset, columns: readonly string[]) =>
  (d.numbers ?? []).filter((n) => columns.includes(n.name));

/**
 * The column of numbers a page needs. Filled in only when there is one sensible answer: the
 * column already chosen, the only one named as a price, or the only one there is. With several to
 * choose from it stays empty and the note asks, so a wrong column is never picked in silence.
 */
export function guessNumber(
  d: ChosenDataset,
  columns: readonly string[],
  was: string,
  { label, above0 = false }: { label: string; above0?: boolean },
): Guess {
  const fit = numbersIn(d, columns)
    .filter((n) => !above0 || n.min > 0)
    .map((n) => n.name);
  const named = fit.filter((n) => PRICE.test(n));
  const name = fit.includes(was)
    ? was
    : named.length === 1
      ? named[0]!
      : fit.length === 1
        ? fit[0]!
        : "";
  if (name) return { name, note: `${label}: ${name}.` };
  if (fit.length > 1)
    return { name, note: `Choose the ${label.toLowerCase()}: it could be ${listed(fit)}.` };
  return {
    name,
    note: above0
      ? "It has no column of numbers that are all above 0, so there are no prices to use."
      : "It has no column of numbers.",
  };
}

/** The first column of dates still there after cleaning. */
export function guessDate(d: ChosenDataset, columns: readonly string[]): Guess {
  const name = (d.dates ?? []).find((n) => columns.includes(n)) ?? "";
  return { name, note: name ? `Date column: ${name}.` : "It has no column of dates." };
}

/** The samples whose cause and effect are known: predictor, then response. */
const PAIRS: Partial<Record<SampleId, [string, string]>> = {
  lab_measurements: ["length_cm", "period_s"],
  unequal_spread: ["x", "y"],
};

/** What a regression explains, and by what. Which of two columns explains the other is a guess. */
export function guessPair(
  d: ChosenDataset,
  columns: readonly string[],
): { predictors: string[]; response: string; note: string } {
  const numbers = numbersIn(d, columns).map((n) => n.name);
  const known = d.source.kind === "sample" ? PAIRS[d.source.sample_id] : undefined;
  if (known?.every((n) => numbers.includes(n)))
    return {
      predictors: [known[0]],
      response: known[1],
      note: `Response: ${known[1]}. Predictor: ${known[0]}.`,
    };
  if (numbers.length === 2)
    return {
      predictors: [numbers[0]!],
      response: numbers[1]!,
      note:
        `Response: ${numbers[1]}. Predictor: ${numbers[0]}. ` +
        "Swap them if you want it the other way round.",
    };
  return {
    predictors: [],
    response: "",
    note:
      numbers.length > 2
        ? `Choose the response and the predictors: it has ${listed(numbers)}.`
        : "A regression needs two columns of numbers, and this data has " +
          `${numbers.length === 1 ? "only one" : "none"}.`,
  };
}

/** The samples with a yearly pattern in monthly rows. */
export const seasonOf = (d: ChosenDataset): string =>
  d.source.kind === "sample" && ["mauna_loa_co2", "monthly_season"].includes(d.source.sample_id)
    ? "12"
    : "";

/** The separator a file's first line uses, when it plainly isn't a comma. */
export function separatorOf(firstLine: string): "comma" | "semicolon" | "tab" {
  if (firstLine.includes(",")) return "comma";
  if (firstLine.includes(";")) return "semicolon";
  return firstLine.includes("\t") ? "tab" : "comma";
}
