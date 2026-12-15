import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "IB Foundations: Quant" };

/** IB Foundations, Quant modules (Track A): IB Mathematics analysis and approaches. */
export default function FoundationsQuantPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations</p>
        <h1>Quant: statistics for IB Maths</h1>
        <p>
          Short statistics modules for IB Maths. Each number on the page says how it was worked out,
          and you can save a run and open it again later.
        </p>
      </header>
      <ul>
        <li>
          <Link href="/foundations/quant/descriptive">Describing data the IB way</Link>: mean,
          median, mode, quartiles, standard deviation, outliers and box plots, and the effect of y =
          a x + b (Maths AA 4.2-4.3).
        </li>
      </ul>
    </>
  );
}
