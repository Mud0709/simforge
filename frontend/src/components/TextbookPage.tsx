import type { ReactNode } from "react";

/**
 * A lab laid out like a page of a physics textbook (Phase 7.2, decision D9): prose with live
 * numbers in a column of about 640px, worked formulas in the margin beside it, figures across
 * both, then the deeper sections in reading order. On narrow screens the margin folds into the
 * text column as an indented note.
 */
export function TextbookPage({
  lede,
  margin,
  status,
  children,
}: {
  /** The set-up in words, with the inputs as live numbers. */
  lede: ReactNode;
  /** Working beside the lede: formulas with this run's numbers. */
  margin?: ReactNode;
  /** One short line read out when it changes (updating, an error, which run is shown). */
  status: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="textbook">
      <div className="tb-lede">{lede}</div>
      {margin && <aside className="tb-margin">{margin}</aside>}
      <p className="tb-status" role="status" aria-live="polite">
        {status}
      </p>
      {children}
    </div>
  );
}

/** A numbered figure with its caption under it ("Figure 1. …"). */
export function Figure({
  n,
  caption,
  children,
}: {
  n: number;
  caption: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="tb-figure">
      {children}
      <figcaption>
        <i>Figure {n}.</i> {caption}
      </figcaption>
    </figure>
  );
}
