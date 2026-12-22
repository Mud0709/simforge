import type { Metadata } from "next";
import Link from "next/link";

import { QuestionList } from "@/components/QuestionList";
import { ECONOMICS, MATHS, PHYSICS } from "@/lib/nav/foundations";
import { MENUS } from "@/lib/nav/menus";

export const metadata: Metadata = { title: "How to use SimForge" };

/** The numbered parts of a page: where each number sits on the picture, in percent of it. */
const PARTS = [
  {
    name: "The question",
    at: [61, 7.9],
    text: "What the page is about. The answer you get after a run comes back to it.",
  },
  {
    name: "The settings",
    at: [2.2, 16.6],
    text: "Type a number or move its slider. On the projectile page you can also drag the arrow.",
  },
  {
    name: "The run button",
    at: [27.6, 66],
    text: "Nothing changes until you press it. It says Launch here and Run on most other pages.",
  },
  {
    name: "The picture",
    at: [50, 25],
    text: "It plays what happened. The dotted line is your run before this one. You can pause it or drag the slider to go back.",
  },
  {
    name: "What happened and why",
    at: [97, 73.5],
    text: "What your change did. You only get a reason if you changed one setting, because with two there's no telling which one did it.",
  },
  {
    name: "Graphs and numbers",
    at: [71.6, 88],
    text: "The tabs switch between graphs. The main numbers sit next to them.",
  },
  {
    name: "Try this",
    at: [2.2, 74.3],
    text: "Something to test when you don't know where to start. Press Another question for the next one.",
  },
] as const;

const WORDS = [
  ["Model", "A simplified version of something real, written as rules a computer can follow."],
  ["Run", "One go at the model with one set of settings."],
  [
    "Exact",
    "The number comes from a formula. It's right for the model, but the model may still leave things out.",
  ],
  [
    "Numerical",
    "The computer worked the number out in many small steps, so there's a small error. The page says how small.",
  ],
  [
    "Check",
    "A test the page does on its own result, such as whether energy was kept. If one fails, a warning appears beside the numbers.",
  ],
  [
    "Assumption",
    "Something the model takes as true to keep things simple, such as gravity being the same at every height.",
  ],
  [
    "Interval",
    "A range that should contain the true value most of the time. A 95% interval should miss about 1 time in 20.",
  ],
  [
    "Reference run",
    "A run you pin so the next ones are drawn over it. The button is under Full results, checks and assumptions.",
  ],
] as const;

const LAB_NOTES: Record<string, string> = {
  Physics: "Start with Projectile. It has the fewest settings to learn.",
  Economics:
    "Start with Solow growth. The economies are made up, so read the direction and size of a change, not the exact number.",
  Quant:
    "Start with Datasets. The data you load there stays loaded on the other Quant pages until you refresh. The pages with “intervals” in their name need no data.",
};

const IB = [
  { name: "Physics", href: "/foundations/physics", modules: PHYSICS },
  { name: "Economics", href: "/foundations/economy", modules: ECONOMICS },
  { name: "Maths", href: "/foundations/quant", modules: MATHS },
];

export default function GuidePage() {
  return (
    <div className="site-page">
      <header className="page-header">
        <h1>How to use SimForge</h1>
        <p>
          Every simulator works the same way, so once you&apos;ve used one you can use them all.
        </p>
        <nav aria-label="On this page" className="page-links">
          <a href="#parts">What&apos;s on a page</a>
          <a href="#first-run">Your first run</a>
          <a href="#where">Where everything is</a>
          <a href="#keep">Going back to a run</a>
          <a href="#words">Words you&apos;ll see</a>
        </nav>
      </header>

      <section aria-labelledby="parts">
        <h2 id="parts">What&apos;s on a page</h2>
        <div className="page-map">
          <figure>
            <picture>
              <source srcSet="/guide/projectile-dark.webp" media="(prefers-color-scheme: dark)" />
              {/* A fixed local picture with a dark twin: next/image has no <picture> source. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/guide/projectile.webp"
                width={1200}
                height={900}
                alt="The projectile page after two launches: settings on the left, the cannon and the ball's path on the right, and the answer under them."
              />
            </picture>
            {PARTS.map((p, i) => (
              <span
                key={p.name}
                className="marker"
                aria-hidden="true"
                style={{ left: `${p.at[0]}%`, top: `${p.at[1]}%` }}
              >
                {i + 1}
              </span>
            ))}
          </figure>
          <ol>
            {PARTS.map((p) => (
              <li key={p.name}>
                <strong>{p.name}</strong>
                <span>{p.text}</span>
              </li>
            ))}
          </ol>
        </div>
        <p>
          Everything else is folded away at the bottom, under{" "}
          <strong>Full results, checks and assumptions</strong>. Open it when you want the
          equations, what the model leaves out, or a file of the data.
        </p>
      </section>

      <section aria-labelledby="first-run">
        <h2 id="first-run">Your first run</h2>
        <ol className="steps">
          <li>
            Open the <Link href="/physics/projectile">projectile page</Link> and press Launch. With
            the settings it starts with, the ball lands about 34 m away.
          </li>
          <li>
            Set the drag coefficient to 0, which takes the air away. Before you launch, guess how
            much further the ball will go.
          </li>
          <li>Press Launch. It lands about 41 m away, and the page says why.</li>
          <li>
            Put the drag back to 0.1 and change something else. If you change one setting at a time,
            you always know what caused the difference.
          </li>
        </ol>
      </section>

      <section aria-labelledby="where">
        <h2 id="where">Where everything is</h2>
        <p>
          The menus at the top hold every simulator. This is the same list, with the question each
          page asks.
        </p>
        {MENUS.filter((m) => m.label in LAB_NOTES).map((m) => (
          <section key={m.label} className="lab-map" aria-labelledby={m.label.toLowerCase()}>
            <h3 id={m.label.toLowerCase()}>{m.label}</h3>
            <p>{LAB_NOTES[m.label]}</p>
            <div className="lab-groups">
              {m.groups.map((g) => (
                <div key={g.heading}>
                  <h4>{g.heading}</h4>
                  <QuestionList links={g.links} />
                </div>
              ))}
            </div>
          </section>
        ))}
        <section className="lab-map" aria-labelledby="ib">
          <h3 id="ib">IB Foundations</h3>
          <p>
            Shorter simulations that follow the IB guide. Each one names its topic and marks the
            parts that are HL or go past the syllabus.
          </p>
          <div className="lab-groups">
            {IB.map((s) => (
              <div key={s.name}>
                <h4>
                  <Link href={s.href}>{s.name}</Link>
                </h4>
                <QuestionList
                  links={s.modules.map((m) => ({
                    href: m.href,
                    label: m.name,
                    question: m.question,
                  }))}
                />
              </div>
            ))}
          </div>
        </section>
      </section>

      <section aria-labelledby="keep">
        <h2 id="keep">Going back to a run</h2>
        <p>
          <Link href="/experiments">Experiments</Link> lists your saved runs. Physics and economics
          runs save themselves. The Quant pages that read a file only save if you tick the box.
        </p>
        <p>
          <strong>Open</strong> takes you back to the page with the same settings filled in.{" "}
          <strong>Replay</strong> works the run out again and tells you if the answer is still the
          same.
        </p>
      </section>

      <section aria-labelledby="words">
        <h2 id="words">Words you&apos;ll see</h2>
        <dl className="words">
          {WORDS.map(([word, meaning]) => (
            <div key={word}>
              <dt>{word}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p>
        Still stuck? Try the <Link href="/faq">questions page</Link>.
      </p>
    </div>
  );
}
