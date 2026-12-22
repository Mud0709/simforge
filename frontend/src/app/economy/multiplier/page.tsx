import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { MultiplierLab } from "@/components/MultiplierLab";

export const metadata: Metadata = { title: "Multiplier model" };

export default function MultiplierPage() {
  return (
    <ModelPage
      title="Multiplier model"
      lead="Change spending or tax and watch the effect build up round by round."
      about={
        <>
          <p>
            When the government spends one more unit, firms pay it out as incomes, households spend
            part of it, and that spending is someone else&apos;s income in the next round. Add up
            the rounds and output rises by more than the first unit. Choose the economy and up to
            four shocks, and watch the rounds build towards a new level, in discrete periods.
          </p>
        </>
      }
    >
      <MultiplierLab />
    </ModelPage>
  );
}
