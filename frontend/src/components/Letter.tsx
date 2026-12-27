import type { Tone } from "@/lib/fields";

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
  // A half-life is T½: the half belongs below the line.
  const [main, below] = children.replace(/(?<=\D)½$/, "_½").split("_");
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
