import type { Metadata } from "next";
import Link from "next/link";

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
  "SimForge is made by Mudit, an IB Diploma student. One aim is to learn the science by building it.",
  "Mudit decides what gets built, how it looks and what each page should teach. The code is written with Claude, an AI coding assistant, working to those decisions.",
];

export default function AboutPage() {
  return (
    <div className="site-page">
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
          width={852}
          height={470}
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
    </div>
  );
}
