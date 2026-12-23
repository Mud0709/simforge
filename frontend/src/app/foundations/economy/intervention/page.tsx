import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { InterventionLab } from "@/components/InterventionLab";

export const metadata: Metadata = { title: "Taxes, subsidies and price controls" };

export default function InterventionPage() {
  return (
    <ModelPage
      title="Taxes, subsidies and price controls"
      lead="Who gains and who loses?"
      tag={<>IB Foundations · Economics 2.7</>}
      about={
        <>
          <p>
            Put an indirect tax or a subsidy on a market, or set a maximum price, a minimum price or
            a minimum wage. Gains and losses are measured by consumer surplus, producer surplus and
            what the government collects or spends. Welfare lost is the fall in the total of the
            three.
          </p>
          <p>
            Limits: the curves are straight lines, and there are no black markets or running costs.
            With a maximum price the goods go to the buyers who value them most; with a minimum
            price the government buys whatever is left over. With a minimum wage the jobs go to the
            people who would work for least, and there are many employers.
          </p>
        </>
      }
    >
      <InterventionLab />
    </ModelPage>
  );
}
