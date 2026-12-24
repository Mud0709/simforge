import type { Metadata } from "next";
import Link from "next/link";

import { PageTransition } from "@/components/PageTransition";
import { LabPicture } from "@/components/LabPicture";
import { ThemeImage } from "@/components/ThemeImage";

export const metadata: Metadata = { title: "About" };

const LABS = [
  {
    lab: "Physics",
    name: "Physics",
    href: "/guide#physics",
    text: "Throws, collisions, orbits, springs and gases.",
  },
  {
    lab: "Economics",
    name: "Economics",
    href: "/guide#economics",
    text: "Growth, spending, prices and interest rates.",
  },
  {
    lab: "Quant",
    name: "Quant",
    href: "/guide#quant",
    text: "Finding patterns in data, and testing whether they're real.",
  },
  {
    lab: "IB",
    name: "IB Foundations",
    href: "/foundations",
    text: "Shorter simulations that follow the IB guide.",
  },
];

/** This page is public: only what the author is happy for anyone to read. */
const AUTHOR = [
  "I'm Mudit, an IB Diploma student. Economics and engineering come naturally to me. I like brainstorming ideas, working out how things fit together and managing a project from start to finish.",
  "As a student, I believe seeing something works better than just reading about it in a textbook. A textbook shows you one graph. It doesn't let you change a number and watch what happens. That's what I wanted, so I made SimForge.",
  "It started with physics and grew into three labs: physics, economics and quant research. Projectile motion is the topic I know best, so that page set the style for the rest. Some of the economics graphs didn't make sense to me at first either. That's why every page now asks a question and answers it in plain words after you run it.",
  "I care about how data is presented. I went through several designs and scrapped most of them because they were too complicated. I want other students to open a page, try something and understand it.",
];

export default function AboutPage() {
  return (
    <PageTransition className="site-page">
      <section className="about-top">
        <div>
          <h1>About SimForge</h1>
          <p className="lead">A set of simulators for physics, economics and data.</p>
          <p>
            A formula in a textbook gives you one answer at a time. Here you can change the numbers
            and watch what they do. You can also see when the formula stops working, such as when a
            ball flies through real air.
          </p>
        </div>
        <ThemeImage
          name="step-again"
          width={846}
          height={440}
          eager
          alt="Two launches of a ball: the one without air goes further."
        />
      </section>

      <section>
        <h2>What&apos;s in it</h2>
        <ul className="about-labs">
          {LABS.map((l) => (
            <li key={l.name}>
              <LabPicture lab={l.lab} />
              <h3>
                <Link href={l.href}>{l.name}</Link>
              </h3>
              <p>{l.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="about-pair">
        <section>
          <h2>How the numbers are checked</h2>
          <p>
            Every run tests its own answer. If there&apos;s an exact formula, the two are compared.
            If there isn&apos;t, the page checks things that must be true, such as momentum being
            the same before and after a collision. When a check fails, the page says so next to the
            numbers.
          </p>
        </section>
        <section>
          <h2>What it can&apos;t do</h2>
          <p>
            Passing a check means the sums are right for the model. It doesn&apos;t mean the model
            matches the real world, so every page lists what it leaves out. The economies are made
            up and the trading rules are examples. Nothing here is a forecast of a real country or
            advice about money.
          </p>
        </section>
      </div>

      <section className="card about-author">
        <h2>Who made it</h2>
        <div>
          {AUTHOR.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>
            The code is on{" "}
            <a href="https://github.com/Mud0709/simforge" rel="noreferrer">
              GitHub
            </a>
            , where anyone can read it.
          </p>
        </div>
      </section>
    </PageTransition>
  );
}
