import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Expected value" };

export default function Page() {
  return (
    <ModelPage
      title="Expected value"
      lead="Is this game worth playing?"
      tag={<>IB Foundations · Maths AA 4.7</>}
      about={
        <>
          <p>
            Multiply each prize by its chance and add them up. That is the expected value: what a
            game pays on average if you play it very often. A game is fair when it costs exactly
            that.
          </p>
          <p>
            Limits: the average tells you nothing sure about your next game, and a few games can go
            either way. The played games are simulated.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.expected_value" />
    </ModelPage>
  );
}
