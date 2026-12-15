import type { Metadata } from "next";
import Link from "next/link";

import { GraphingLab } from "@/components/GraphingLab";

export const metadata: Metadata = { title: "Graphs with error bars" };

export default function GraphingPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · Tool 3
        </p>
        <h1>Graphs with error bars</h1>
        <p>
          Every point on an IB graph carries an error bar. The maximum- and minimum-gradient
          straight lines that still pass through every bar give the range of possible gradients, and
          half that range is the gradient&apos;s uncertainty. Here those lines are found exactly
          instead of by eye. This version draws y bars only; IB graphs often need bars on both axes.
        </p>
        <p className="note">
          If you use this for assessed work, check that your teacher allows it, cite it, and make
          sure you can explain every step yourself.{" "}
          <Link href="/foundations/physics/uncertainty">Propagating uncertainties</Link> is the
          other half of Tool 3.
        </p>
      </header>
      <GraphingLab />
    </>
  );
}
