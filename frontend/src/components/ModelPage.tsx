import type { ReactNode } from "react";

import { Maths } from "./Maths";
import { WORDS, type Word } from "@/lib/words";
import { AboutProvider } from "./AboutModel";
import { LinkGuard } from "./LinkGuard";
import { PageTransition } from "./PageTransition";
import { StartAgain } from "./StartAgain";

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
  words = [],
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
  /** Words the page uses that a student may not have met, each explained in one line. */
  words?: readonly Word[];
  children: ReactNode;
}) {
  const text = (
    <div className="about-text">
      {tag && <p className="page-tag">{tag}</p>}
      {about}
    </div>
  );
  return (
    <PageTransition>
      <AboutProvider about={foldAbout ? null : text}>
        <header className="page-header lab-header">
          <h1>{title}</h1>
          <p>{lead}</p>
          {links && <p className="page-links">{links}</p>}
        </header>
        <StartAgain>
          <LinkGuard>{children}</LinkGuard>
        </StartAgain>
        {words.length > 0 && (
          <section className="card words" aria-labelledby="words-heading">
            <h2 id="words-heading">Words on this page</h2>
            <dl>
              {words.map((w) => (
                <div key={w}>
                  <dt>
                    <Maths text={WORDS[w][0]} />
                  </dt>
                  <dd>
                    <Maths text={WORDS[w][1]} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {foldAbout && (
          <details className="card ws-details">
            <summary>How the model works</summary>
            {text}
          </details>
        )}
      </AboutProvider>
    </PageTransition>
  );
}
