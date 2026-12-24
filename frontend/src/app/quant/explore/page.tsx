import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { ExploreLab } from "@/components/ExploreLab";

export const metadata: Metadata = { title: "Explore a dataset" };

export default function ExplorePage() {
  return (
    <ModelPage
      title="Explore a dataset"
      words={["autocorrelation", "lag"]}
      lead="What should you know before you model this data?"
      about={
        <>
          <p>
            This page plots the columns against each other and over time. It also finds gaps in the
            dates and measures how much each value resembles the next one.
          </p>
          <p>
            Limits: it describes this data and tests nothing. The link between rows is measured one
            row apart and along a straight line, so slower patterns such as seasons can be missed.
          </p>
        </>
      }
      foldAbout
    >
      <ExploreLab />
    </ModelPage>
  );
}
