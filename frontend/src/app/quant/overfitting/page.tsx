import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { OverfitLab } from "@/components/OverfitLab";

export const metadata: Metadata = { title: "Overfitting" };

export default function OverfittingPage() {
  return (
    <ModelPage
      title="Overfitting"
      lead="Try many trading rules on one series and see how good luck alone can look."
      about={
        <>
          <p>
            Try enough trading-rule settings on one price series and one of them will look
            brilliant, even if every setting is useless: the best of many coin-tossers always looks
            skilled. Here a whole grid of settings is ranked on the first part of the series, then
            every setting is graded on the part it never saw. Shuffling the in-sample returns shows
            how good the best setting looks when there is nothing in the order of the prices to
            find, and the deflated Sharpe ratio asks how confident we can be once the number of
            tries is counted.
          </p>
        </>
      }
      foldAbout
    >
      <OverfitLab />
    </ModelPage>
  );
}
