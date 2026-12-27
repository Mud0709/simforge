import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PageTransition } from "@/components/PageTransition";
import { LabPicture } from "@/components/LabPicture";
import { MAX_RUNS, RUNS_IN_BROWSER } from "@/lib/runs/browserRuns";

export const metadata: Metadata = { title: "Questions" };

const GROUPS: {
  heading: string;
  about: string;
  picture: string;
  items: { q: string; a: ReactNode }[];
}[] = [
  {
    heading: "Using it",
    about: "Getting a run going, and what to do when one won't start.",
    picture: "Projectile",
    items: [
      {
        q: "Where do I start?",
        a: (
          <>
            Open <Link href="/physics/projectile">Projectile</Link> and press Launch. The{" "}
            <Link href="/guide#first-run">guide</Link> walks you through a first run.
          </>
        ),
      },
      {
        q: "Why didn't the page tell me why the answer changed?",
        a: "You probably changed two settings at once, so the page can't tell which one did it. Put one back and run again. A few settings, such as the solver's, don't get a reason either.",
      },
      {
        q: "Why won't my run start?",
        a: "One of the numbers is outside what the page can work out properly. The message under the box gives the range that works. Some runs are refused because they'd take too long, and that message says which number to lower.",
      },
      {
        q: "Can I use my own data on the Quant pages?",
        a: (
          <>
            Yes. Press “Use my own CSV file” on any of them and check that it picked the right
            columns. If the numbers look wrong, change how the file is read on the{" "}
            <Link href="/quant/datasets">Datasets page</Link>.
          </>
        ),
      },
      {
        q: "Does it work on a phone?",
        a: "Yes. The settings, picture and graphs stack in one column. A laptop is easier for comparing runs.",
      },
      {
        q: `It says it could not reach ${RUNS_IN_BROWSER ? "SimForge" : "the SimForge API"}. What now?`,
        a: RUNS_IN_BROWSER
          ? "Your connection dropped twice in a row, or the part that does the calculations is down. Check your connection, wait a minute and press the button again."
          : "The part that does the calculations isn't running. If you run SimForge on your own computer, start it with make dev, which starts both parts.",
      },
    ],
  },
  {
    heading: "Trusting the numbers",
    about: "How far you can rely on an answer, and where it stops being useful.",
    picture: "Economics",
    items: [
      {
        q: "Are the answers right?",
        a: "They're right for the model, within the error the page shows. Where there's an exact formula, the page compares its answer with it. Where there isn't, it uses other tests, such as whether energy was kept. Open Full results, checks and assumptions to see them.",
      },
      {
        q: "Why doesn't it match my experiment?",
        a: "Real life has things the model leaves out, such as wind, spin or friction. The list of assumptions is the first place to look.",
      },
      {
        q: "Are the economies real countries?",
        a: "No. The numbers are chosen to show how each model behaves. They don't describe or predict a real country. The one exception is the Lorenz curve page, where you can load the real income shares of four countries from the World Bank.",
      },
      {
        q: "Can I use the backtests to trade?",
        a: "No. They show how a rule would have done on past or made-up prices. The overfitting page shows how easily a rule looks good by luck.",
      },
      {
        q: "Can I use a graph from here in my coursework?",
        a: "Check with your teacher first. If you do, say it comes from a simulation, name the page, and give the settings and assumptions. It doesn't replace your own measurements.",
      },
    ],
  },
  {
    heading: "Your data and saved runs",
    about: "What's kept, who can see it and how to get it back out.",
    picture: "Experiments",
    items: [
      {
        q: "What happens to a file I upload?",
        a: "The server reads it to do the calculation and doesn't keep it. A saved run holds the settings, a few totals and a code that identifies the file. It doesn't hold the rows or the column names.",
      },
      {
        q: "Who can see my saved runs?",
        a: RUNS_IN_BROWSER
          ? `Only people who use this browser. Your runs are kept here and not on the server, so they won't show up on your other devices. It keeps ${MAX_RUNS}, and lets the oldest go first, but runs with a name or a note stay longest.`
          : "Anyone using the same copy of SimForge. There are no accounts, so there's one shared list. If it runs on your own computer, that's just you.",
      },
      {
        q: "How do I find a run again?",
        a: "Give it a name. There's a box for it under the answer on every page that saves runs, and Experiments lists the run under that name. You can also add or change a name there later.",
      },
      {
        q: "Can I get the data out?",
        a: "Yes. Press One-page report under the answer to print a result or save it as a PDF. Open Full results, checks and assumptions for CSV files of the results. Experiments has a JSON file for every saved run.",
      },
      {
        q: "Can I delete a saved run?",
        a: RUNS_IN_BROWSER
          ? "Yes. Press Delete beside it in Experiments. Clearing this site's data in your browser settings deletes them all at once. A deleted run can't be brought back."
          : "Yes. Press Delete beside it in Experiments. A deleted run can't be brought back.",
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <PageTransition className="site-page">
      <header className="page-header">
        <h1>Questions</h1>
        <p>
          If you&apos;re new here, the <Link href="/guide">guide</Link> is a better place to start.
        </p>
      </header>
      {GROUPS.map((g) => (
        <section key={g.heading} className="faq-group">
          <div className="lab-intro">
            <LabPicture lab={g.picture} />
            <h2>{g.heading}</h2>
            <p>{g.about}</p>
          </div>
          <div className="faq card">
            {g.items.map((i) => (
              <details key={i.q}>
                <summary>{i.q}</summary>
                <p>{i.a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </PageTransition>
  );
}
