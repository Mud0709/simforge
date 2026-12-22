import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "About" };

/**
 * The author's own words, one string per paragraph. Empty until the author writes them; the
 * page then shows them in place of the line saying so. This page is public.
 */
const AUTHOR: readonly string[] = [];

export default function AboutPage() {
  return (
    <div className="site-page">
      <header className="page-header">
        <h1>About SimForge</h1>
        <p>A set of simulators for physics, economics and data.</p>
      </header>

      <section>
        <h2>What it&apos;s for</h2>
        <p>
          A formula in a textbook gives you one answer at a time. Here you can change the numbers
          and watch what they do. You can also see when the formula stops working, such as when a
          ball flies through real air.
        </p>
        <p>
          There are three labs: <Link href="/guide#physics">Physics</Link>,{" "}
          <Link href="/guide#economics">Economics</Link> and <Link href="/guide#quant">Quant</Link>.{" "}
          <Link href="/foundations">IB Foundations</Link> has shorter simulations that follow the IB
          guide.
        </p>
      </section>

      <section>
        <h2>How the numbers are checked</h2>
        <p>
          Every run tests its own answer. If there&apos;s an exact formula, the two are compared. If
          there isn&apos;t, the page checks things that must be true, such as momentum being the
          same before and after a collision. When a check fails, the page says so next to the
          numbers.
        </p>
        <p>
          Passing means the sums are right for the model. It doesn&apos;t mean the model matches the
          real world, so every page lists what it leaves out.
        </p>
      </section>

      <section>
        <h2>What it can&apos;t do</h2>
        <p>
          The economies are made up and the trading rules are examples. Nothing here is a forecast
          of a real country or advice about money.
        </p>
      </section>

      <section>
        <h2>Who made it</h2>
        {AUTHOR.length > 0 ? (
          AUTHOR.map((p) => <p key={p}>{p}</p>)
        ) : (
          <p className="to-write">The author hasn&apos;t written this part yet.</p>
        )}
        <p>
          The code is on{" "}
          <a href="https://github.com/Mud0709/simforge" rel="noreferrer">
            GitHub
          </a>
          .
        </p>
      </section>
    </div>
  );
}
