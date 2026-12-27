import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { OverfitLab } from "@/components/OverfitLab";

export const metadata: Metadata = { title: "Overfitting" };

export default function OverfittingPage() {
  return (
    <ModelPage
      title="Overfitting"
      words={["sharpe", "outOfSample", "psr", "dsr", "longShort", "basisPoint"]}
      lead="Is the best rule good, or just lucky?"
      about={
        <>
          <p>
            Try enough settings of a trading rule on one price series and one of them will look good
            even if they are all useless. Here every setting is ranked on the first part of the
            series, then checked on the part it never saw.
          </p>
          <p>
            Shuffling the price moves shows how good the best setting looks when their order holds
            no pattern. The deflated Sharpe ratio is another check that allows for the number of
            settings tried.
          </p>
          <p>
            Limits: shuffling is a fair comparison only if the moves could have come in any order,
            and real prices have calm and wild spells. Only one series and one split are tested. The
            settings on show at first were chosen because their winner fails later. With others, the
            best rule can also do well on the later prices, by luck.
          </p>
        </>
      }
      foldAbout
    >
      <OverfitLab />
    </ModelPage>
  );
}
