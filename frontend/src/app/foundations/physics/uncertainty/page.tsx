import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { UncertaintyLab } from "@/components/UncertaintyLab";

export const metadata: Metadata = { title: "Propagating uncertainties" };

export default function UncertaintyPage() {
  return (
    <ModelPage
      title="Propagating uncertainties"
      lead="Combine two measurements and see how far off the answer could be."
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · Tool 3
        </>
      }
      about={
        <>
          <p>
            A measurement a ± Δa means the true value lies somewhere in a range. Combine two of them
            and the result has a range too. The IB rule estimates it in a few lines; here it sits
            beside the true worst case and a random sample, so you can see what the rule gets right
            and what it leaves out. Try predicting the IB answer before you run.
          </p>
          <p className="note">
            If you use this for assessed work, check that your teacher allows it, cite it, and make
            sure you can explain every step yourself.{" "}
            <Link href="/foundations/physics/graphing">Graphs with error bars</Link> is the other
            half of Tool 3.
          </p>
        </>
      }
    >
      <UncertaintyLab />
    </ModelPage>
  );
}
