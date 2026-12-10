import type { Metadata } from "next";

import { ExploreLab } from "@/components/ExploreLab";

export const metadata: Metadata = { title: "Explore a dataset" };

export default function ExplorePage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Quant Research Lab</p>
        <h1>Explore a dataset</h1>
        <p>
          Look at the cleaned table before modelling it: how numeric columns move together, how they
          change over time, where the time axis has gaps, and how much each value resembles the
          next. This describes the data; it does not test or predict anything.
        </p>
      </header>
      <ExploreLab />
    </>
  );
}
