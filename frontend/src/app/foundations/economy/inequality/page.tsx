import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader";
import { InequalityLab } from "@/components/InequalityLab";

export const metadata: Metadata = { title: "Lorenz curve and Gini coefficient" };

export default function InequalityPage() {
  return (
    <>
      <PageHeader
        title="Lorenz curve and Gini coefficient"
        lead="Set each group’s income, add a tax and a transfer, and watch the Lorenz curve move."
        tag={<>IB Foundations · Economics 3.4</>}
      >
        <p>
          Enter the income share of each fifth (or tenth) of households and see the Lorenz curve and
          the Gini coefficient. Then add a flat income tax and hand some or all of the revenue back
          as an equal cash transfer: which part of the policy actually reduces inequality?
          Calculating the Gini is an extension; IB asks you to interpret it.
        </p>
      </PageHeader>
      <InequalityLab />
    </>
  );
}
