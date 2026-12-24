import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { InequalityLab } from "@/components/InequalityLab";

export const metadata: Metadata = { title: "Lorenz curve and Gini coefficient" };

export default function InequalityPage() {
  return (
    <ModelPage
      title="Lorenz curve and Gini coefficient"
      lead="How far can taxes close the gap?"
      tag={<>IB Foundations · Economics 3.4</>}
      about={
        <>
          <p>
            Enter the income of each fifth (or tenth) of households to get the Lorenz curve and the
            Gini coefficient. Then add an income tax, with one rate or with bands, and pay some or
            all of it back as an equal transfer to every group. The IB asks you to interpret the
            Gini; calculating it goes beyond the syllabus.
          </p>
          <p>
            Limits: people earn the same however high the tax is. Everyone inside a group has the
            same income, so the Gini for individual households would be at least as high as this
            one.
          </p>
        </>
      }
    >
      <InequalityLab />
    </ModelPage>
  );
}
