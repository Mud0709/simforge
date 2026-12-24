import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { MultiplierLab } from "@/components/MultiplierLab";

export const metadata: Metadata = { title: "Multiplier model" };

export default function MultiplierPage() {
  return (
    <ModelPage
      title="Multiplier model"
      words={["mpc", "importShare", "spentAgain"]}
      lead="How far does extra spending spread?"
      about={
        <>
          <p>
            When the government spends one more unit, firms pay it out as incomes. Households spend
            part of it, and that spending is someone else&apos;s income in the next round. Add up
            the rounds and output rises by at least the first unit. You choose the economy and up to
            four shocks.
          </p>
          <p>
            Limits: prices and interest rates never change, and firms can always produce more. In a
            real economy near full employment, part of the extra spending would raise prices
            instead.
          </p>
        </>
      }
    >
      <MultiplierLab />
    </ModelPage>
  );
}
