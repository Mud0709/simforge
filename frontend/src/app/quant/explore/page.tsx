import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { ExploreLab } from "@/components/ExploreLab";

export const metadata: Metadata = { title: "Explore a dataset" };

export default function ExplorePage() {
  return (
    <ModelPage
      title="Explore a dataset"
      lead="Look at the columns together and over time before you model them."
      about={
        <>
          <p>
            Look at the cleaned table before modelling it: how numeric columns move together, how
            they change over time, where the time axis has gaps, and how much each value resembles
            the next. This describes the data; it does not test or predict anything.
          </p>
        </>
      }
      foldAbout
    >
      <ExploreLab />
    </ModelPage>
  );
}
