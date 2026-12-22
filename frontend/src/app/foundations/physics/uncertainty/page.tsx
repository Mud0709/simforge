import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { UncertaintyLab } from "@/components/UncertaintyLab";

export const metadata: Metadata = { title: "Propagating uncertainties" };

export default function UncertaintyPage() {
  return (
    <ModelPage
      title="Propagating uncertainties"
      lead="How far off could the answer be?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · Tool 3
        </>
      }
      about={
        <>
          <p>
            A measurement a ± Δa means the true value is somewhere in that range. Combine two
            measurements and the answer has a range too. This page works out the IB rule step by
            step, then compares it with the true worst case and with a random sample. Try working
            out the IB answer yourself before you run it.
          </p>
          <p>
            Limits: the errors in a and b are taken to be independent of each other. The random
            sample also needs a shape for the errors, which the IB doesn&apos;t give, so you choose
            it.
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
