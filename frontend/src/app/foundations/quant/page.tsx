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
          Short, IB-aligned modules that use the Quant Research Lab&apos;s standards: every number
          says how it was obtained, and every run is checked and recorded.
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
