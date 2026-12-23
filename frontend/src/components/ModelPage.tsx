import type { ReactNode } from "react";

import { AboutProvider } from "./AboutModel";

/**
 * A model page: its name, the question it answers and the simulator. The full description waits
 * in the fold at the bottom with the checks and assumptions, so nothing stands between the
 * question and the simulator.
 */
export function ModelPage({
  title,
  lead,
  tag,
  links,
  about,
  foldAbout = false,
  children,
}: {
  title: string;
  /** The question the page answers; the answer after a run picks up its words. */
  lead: string;
  /** Where the topic sits in a syllabus. */
  tag?: ReactNode;
  /** Closely related pages. */
  links?: ReactNode;
  /** What the model is, in full, and where it stops being realistic. */
  about: ReactNode;
  /** For pages without a `Workspace`, whose own fold would hold the description. */
  foldAbout?: boolean;
  children: ReactNode;
}) {
  const text = (
    <div className="about-text">
      {tag && <p className="page-tag">{tag}</p>}
      {about}
    </div>
  );
  return (
    <AboutProvider about={foldAbout ? null : text}>
      <header className="page-header lab-header">
        <h1>{title}</h1>
        <p>{lead}</p>
        {links && <p className="page-links">{links}</p>}
      </header>
      {children}
      {foldAbout && (
        <details className="card ws-details">
          <summary>How the model works</summary>
          {text}
        </details>
      )}
    </AboutProvider>
  );
}
