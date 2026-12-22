import type { ReactNode } from "react";

/**
 * The top of a model page: its name, one sentence on what to do here, and the full description
 * one click away, so the simulator itself starts near the top of the screen.
 */
export function PageHeader({
  title,
  lead,
  tag,
  links,
  children,
}: {
  title: string;
  /** The question the page answers, or one plain sentence on what it lets you try. */
  lead: string;
  /** Where the topic sits in a syllabus. */
  tag?: ReactNode;
  /** Closely related pages. */
  links?: ReactNode;
  /** The full description. */
  children: ReactNode;
}) {
  return (
    <header className="page-header lab-header">
      <h1>{title}</h1>
      <p>{lead}</p>
      {links && <p className="page-links">{links}</p>}
      <details className="about">
        <summary>About this model</summary>
        <div className="about-text">
          {tag && <p className="page-tag">{tag}</p>}
          {children}
        </div>
      </details>
    </header>
  );
}
