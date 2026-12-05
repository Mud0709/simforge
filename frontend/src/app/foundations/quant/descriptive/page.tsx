import type { Metadata } from "next";

import { DescriptiveLab } from "@/components/DescriptiveLab";

export const metadata: Metadata = { title: "Describing data the IB way" };

export default function DescriptivePage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations · Quant · Maths AA 4.2-4.3</p>
        <h1>Describing data the IB way</h1>
        <p>
          Type or paste a data set to get its mean, median, mode, quartiles, standard deviation and
          outliers, with a box plot. The quartiles and standard deviation are shown twice: the IB
          way (what your calculator gives) and the interpolated way that spreadsheets and the Quant
          lab use, so you can see why they disagree. Then transform the data with y = a x + b and
          check the rules for how each statistic changes.
        </p>
      </header>
      <DescriptiveLab />
    </>
  );
}
