import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { DescriptiveLab } from "@/components/DescriptiveLab";

export const metadata: Metadata = { title: "Describing data the IB way" };

export default function DescriptivePage() {
  return (
    <ModelPage
      title="Describing data the IB way"
      lead="What’s typical, and what stands out?"
      tag={<>IB Foundations · Quant · Maths AA 4.2-4.3</>}
      about={
        <>
          <p>
            Type or paste some data to get its mean, median, mode, quartiles, standard deviation and
            outliers. Quartiles and standard deviation are given twice: the IB way, which is what
            your calculator gives, and the way spreadsheets do it. It also groups the data for a
            histogram and a cumulative frequency graph. You can also change every value with y = ax
            + b and see what happens to each statistic.
          </p>
          <p>
            Limits: an outlier here is a value more than 1.5 × IQR beyond the quartiles, which is a
            rule and doesn&apos;t mean the value is wrong. σ treats your data as the whole
            population.
          </p>
        </>
      }
    >
      <DescriptiveLab />
    </ModelPage>
  );
}
