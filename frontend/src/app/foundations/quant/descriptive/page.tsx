import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { DescriptiveLab } from "@/components/DescriptiveLab";

export const metadata: Metadata = { title: "Describing data the IB way" };

export default function DescriptivePage() {
  return (
    <ModelPage
      title="Describing data the IB way"
      lead="Type in some data and get its averages, spread and outliers, with a box plot."
      tag={<>IB Foundations · Quant · Maths AA 4.2-4.3</>}
      about={
        <>
          <p>
            Type or paste a data set to get its mean, median, mode, quartiles, standard deviation
            and outliers, with a box plot. The quartiles and standard deviation are shown twice: the
            IB way (what your calculator gives) and the interpolated way that spreadsheets and the
            Quant lab use, so you can see why they disagree. Then transform the data with y = a x +
            b and check the rules for how each statistic changes.
          </p>
        </>
      }
    >
      <DescriptiveLab />
    </ModelPage>
  );
}
