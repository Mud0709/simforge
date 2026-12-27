import type { Tones } from "@/lib/lessons/types";
import { Maths } from "./Maths";

/** A sentence in which {v} is the letter v. */
export function Letters({ text, tones }: { text: string; tones?: Tones }) {
  // A number stays on the same line as its unit.
  const joined = text.replace(
    /(\d) (?=(?:m|s|N|J|V|A|W|K|kg|Hz|nm|kPa|°C|Ω|km)(?![A-Za-z]))/g,
    "$1\u00a0",
  );
  return <Maths text={joined} tones={tones} />;
}
