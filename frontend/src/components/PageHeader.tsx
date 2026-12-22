import type { ReactNode } from "react";

import type { Guide } from "@/lib/workspace/guides";

/**
 * The top of a model page: its name, one sentence on what to do here, and the full description
 * one click away, so the simulator itself starts near the top of the screen.
 */
export function PageHeader({
  title,
  lead,
  tag,
  links,
  guide,
  children,
}: {
  title: string;
  /** One plain sentence: what this page lets you try. */
  lead: string;
  /** Where the topic sits in a syllabus. */
  tag?: ReactNode;
  /** Closely related pages. */
  links?: ReactNode;
  /** What the page is for and how to read it, for a first visit. */
  guide?: Guide;
  /** The full description. */
  children: ReactNode;
}) {
  return (
    <header className="page-header lab-header">
      <h1>{title}</h1>
      <p>{lead}</p>
      {links && <p className="page-links">{links}</p>}
      {guide && (
        <details className="about guide">
          <summary>How to use this</summary>
          <GuideText guide={guide} />
        </details>
      )}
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

function GuideText({ guide }: { guide: Guide }) {
  return (
    <div className="card guide-text">
      <section>
        <h2>What it is for</h2>
        <p>{guide.purpose}</p>
      </section>
      <section>
        <h2>Try this first</h2>
        <ol>
          {guide.tryIt.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Reading the graph</h2>
        <dl>
          {guide.reading.map(([mark, meaning]) => (
            <div key={mark}>
              <dt>{mark}:</dt> <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>Where it stops being realistic</h2>
        <p>{guide.limits}</p>
      </section>
    </div>
  );
}
