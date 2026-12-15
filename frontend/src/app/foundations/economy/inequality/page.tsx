import type { Metadata } from "next";

import { InequalityLab } from "@/components/InequalityLab";

export const metadata: Metadata = { title: "Lorenz curve and Gini coefficient" };

export default function InequalityPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">IB Foundations · Economics 3.4</p>
        <h1>Lorenz curve and Gini coefficient</h1>
        <p>
          Enter the income share of each fifth (or tenth) of households and see the Lorenz curve and
          the Gini coefficient. Then add a flat income tax and hand some or all of the revenue back
          as an equal cash transfer: which part of the policy actually reduces inequality?
          Calculating the Gini is an extension; IB asks you to interpret it.
        </p>
      </header>
      <InequalityLab />
    </>
  );
}
