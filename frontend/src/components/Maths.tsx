import { Fragment, type ReactNode, memo, useMemo } from "react";

import { type Node, isTall, parse } from "@/lib/maths/parse";
import type { Tones } from "@/lib/lessons/types";
import { Letter } from "./Letter";

/**
 * Text with its formulas in proper notation: a numerator over its denominator, a root over all its
 * terms, indices raised or lowered. `whole` says that all of it is a formula; otherwise it is a
 * sentence, and {v} in it is a letter of the page. A screen reader gets the line as it was typed.
 */
export const Maths = memo(function Maths({
  text,
  whole = false,
  tones,
}: {
  text: string;
  whole?: boolean;
  tones?: Tones;
}) {
  const { nodes, rich } = useMemo(() => parse(text, whole), [text, whole]);
  const drawn = <Pieces nodes={nodes} whole={whole} tones={tones} />;
  if (!rich && !whole && !text.includes("{")) return text;
  if (!rich) return whole ? <span className="maths-whole">{drawn}</span> : drawn;
  return (
    <span className={whole ? "maths maths-whole" : "maths"}>
      <span className="sr-only">{text.replace(/(?<![_^])\{([^{}]+)\}/g, whole ? "$&" : "$1")}</span>
      <span aria-hidden="true">{drawn}</span>
    </span>
  );
});

interface Drawing {
  nodes: readonly Node[];
  whole: boolean;
  tones?: Tones;
}

function Pieces({ nodes, ...how }: Drawing): ReactNode {
  const drawn = nodes.map((node, i) => (
    <Piece key={i} node={node} before={nodes[i - 1]} {...how} />
  ));
  // A line may break beside a drawn fraction, which would part ½ from mv²: what was typed without
  // a space stays together.
  const out: ReactNode[] = [];
  for (let i = 0; i < nodes.length;) {
    let end = i;
    while (end < nodes.length && !spaced(nodes[end]!)) end++;
    const run = drawn.slice(i, end);
    if (run.length > 1 && isTall(nodes.slice(i, end)))
      out.push(
        <span key={`run${i}`} className="together">
          {run}
        </span>,
      );
    else out.push(...run);
    if (end < nodes.length) out.push(drawn[end]);
    i = end + 1;
  }
  return out;
}

const spaced = (node: Node) => node.is === "text" && /\s/.test(node.text);

function Piece({
  node,
  before,
  ...how
}: Omit<Drawing, "nodes"> & { node: Node; before: Node | undefined }): ReactNode {
  switch (node.is) {
    case "text":
      return node.text;
    case "atom":
      if (node.kind === "letter") return <Letter tone={how.tones?.[node.text]}>{node.text}</Letter>;
      // Only a line that is all formula sets its letters in italics; in a sentence they stay as
      // they are in the words around them.
      return how.whole && node.kind === "variable" ? <i>{node.text}</i> : node.text;
    case "sub":
      return (
        <sub>
          <Pieces nodes={node.inside} {...how} />
        </sub>
      );
    case "sup":
      // ² after a letter is a character of the font; after a tall bracket it has to go higher up.
      return node.glyph && !(before && isTall([before])) && !/[ⁿᵏᵍᵀᵉ]/.test(node.glyph) ? (
        node.glyph
      ) : (
        <sup className={before && isTall([before]) ? "high" : undefined}>
          <Pieces nodes={node.inside} {...how} />
        </sup>
      );
    case "group":
      return isTall(node.inside) ? (
        <span className="tall" data-bracket={node.open}>
          <span className="tall-in">
            <Pieces nodes={node.inside} {...how} />
          </span>
        </span>
      ) : (
        <Fragment>
          {node.open}
          <Pieces nodes={node.inside} {...how} />
          {node.close}
        </Fragment>
      );
    case "fraction":
      return (
        <span className="frac" data-tall={isTall(node.top) || undefined}>
          <span>
            <Pieces nodes={node.top} {...how} />
          </span>
          <span>
            <Pieces nodes={node.bottom} {...how} />
          </span>
        </span>
      );
    case "root":
      return (
        <span className="root">
          {node.index && <span className="root-index">{node.index}</span>}
          {/* The sign stretches to the height of what it covers; its line keeps its thickness. */}
          <svg viewBox="0 0 10 20" preserveAspectRatio="none">
            <path d="M0.5 12.5 L2.6 11 L5.6 19 L9.9 0.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="root-in">
            <Pieces nodes={node.inside} {...how} />
          </span>
        </span>
      );
  }
}
