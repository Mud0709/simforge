import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Binomial and normal distributions" };

export default function Page() {
  return (
    <ModelPage
      title="Binomial and normal distributions"
      lead="How many tries until luck evens out?"
      tag={<>IB Foundations · Maths AA 4.8, 4.9 and 4.12</>}
      about={
        <>
          <p>
            Flip ten coins and count the heads: that is one try of a binomial distribution. Measure
            one person’s height: that is one try of a normal distribution. A few tries can give
            almost anything. With more of them, the bars settle towards the shape the formula
            expects.
          </p>
          <p>
            Limits: the tries don’t affect each other and the chances never change. The computer’s
            random numbers follow a recipe, so the same settings always give the same luck.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.distributions" />
    </ModelPage>
  );
}
