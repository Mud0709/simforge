import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Conditional probability" };

export default function Page() {
  return (
    <ModelPage
      title="Conditional probability"
      lead="How much does a clue change the chance?"
      tag={<>IB Foundations · Maths AA 4.6, 4.11 and 4.13</>}
      about={
        <>
          <p>
            P(A|B) is the chance of A once you know that B happened. You stop looking at everyone
            and look only at those with B. Sometimes that changes the chance a lot, and sometimes,
            when A and B are independent, not at all.
          </p>
          <p>
            Limits: the chances you type in are taken as exactly right, and the person or item is
            picked at random. A clue that changes a chance doesn’t have to be the cause.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.probability" />
    </ModelPage>
  );
}
