import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Inverse normal" };

export default function Page() {
  return (
    <ModelPage
      title="Inverse normal"
      lead="Which value has this share of the others below it?"
      tag={<>IB Foundations · Maths AA 4.9 and 4.12</>}
      links={
        <Link href="/foundations/quant/distributions">
          Go forwards, from values to a probability
        </Link>
      }
      about={
        <>
          <p>
            Usually you know a value and ask how likely it is to get less. Here it is the other way
            round: you know the share and look for the value. A calculator’s invNorm gives z, the
            number of standard deviations from the mean, and x = μ + zσ turns it into a value. If μ
            or σ is the unknown, you solve the same equation for it.
          </p>
          <p>
            Limits: this works for values that follow a normal distribution. Real data only come
            close to one, and least so far from the mean.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.inverse_normal" />
    </ModelPage>
  );
}
