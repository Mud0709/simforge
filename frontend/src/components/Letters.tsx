import { Fragment } from "react";

/** The colour each letter keeps on the settings, the picture and the graphs. */
const TONES: Record<string, string> = { u: "v", v: "v", a: "a", s: "s" };

/** A quantity's own letter, large or in a sentence. */
export function Letter({ children, big = false }: { children: string; big?: boolean }) {
  return (
    <b
      className={big ? "letter letter-big" : "letter"}
      data-tone={TONES[children]}
      // Beside a setting it repeats the name that is already read out.
      aria-hidden={big || undefined}
    >
      {children}
    </b>
  );
}

/** A sentence in which {v} is the letter v. */
export function Letters({ text }: { text: string }) {
  // A number stays on the same line as its unit.
  return text
    .replace(/(\d) (?=[ms]\b)/g, "$1\u00a0")
    .split(/\{(.+?)\}/)
    .map((part, i) =>
      i % 2 ? <Letter key={i}>{part}</Letter> : <Fragment key={i}>{part}</Fragment>,
    );
}
