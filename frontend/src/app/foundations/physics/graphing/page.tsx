import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { GraphingLab } from "@/components/GraphingLab";

export const metadata: Metadata = { title: "Graphs with error bars" };

export default function GraphingPage() {
  return (
    <ModelPage
      title="Graphs with error bars"
      lead="How sure can you be of the gradient?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · Tool 3
        </>
      }
      about={
        <>
          <p>
            The maximum- and minimum-gradient lines are the straight lines with the largest and
            smallest gradients that still pass through every error bar. Half the difference between
            their gradients is the gradient&apos;s uncertainty. By hand you draw them by eye; here
            they are found exactly.
          </p>
          <p>
            Limits: only y has error bars here, and IB graphs often need them on x too. A line
            counts as fitting if it passes anywhere through each bar.
          </p>
          <p className="note">
            If you use this for assessed work, check that your teacher allows it, cite it, and make
            sure you can explain every step yourself.{" "}
            <Link href="/foundations/physics/uncertainty">Propagating uncertainties</Link> is the
            other half of Tool 3.
          </p>
        </>
      }
    >
      <GraphingLab />
    </ModelPage>
  );
}
