import { Fragment } from "react";

import type { Tone } from "@/lib/fields";
import type { Tones } from "@/lib/lessons/types";

/** A quantity's own letter, large or in a sentence; what follows a "_" goes below the line. */
export function Letter({
  children,
  tone,
  big = false,
}: {
  children: string;
  /** The colour the quantity has on this page's picture and graphs. */
  tone?: Tone;
  big?: boolean;
}) {
  const [main, below] = children.split("_");
  return (
    <b
      className={big ? "letter letter-big" : "letter"}
      data-tone={tone}
      data-long={children.length > 1 || undefined}
      // Beside a setting it repeats the name that is already read out.
      aria-hidden={big || undefined}
    >
      {main}
      {below && <sub>{below}</sub>}
    </b>
  );
}

/** A sentence in which {v} is the letter v. */
export function Letters({ text, tones = {} }: { text: string; tones?: Tones }) {
  // A number stays on the same line as its unit.
  return text
    .replace(/(\d) (?=(?:m|s|N|J|V|A|W|K|kg|Hz|nm|kPa|°C|Ω|km)(?![A-Za-z]))/g, "$1\u00a0")
    .split(/\{(.+?)\}/)
    .map((part, i) =>
      i % 2 ? (
        <Letter key={i} tone={tones[part]}>
          {part}
        </Letter>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
}
