import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Sampling" };

export default function Page() {
  return (
    <ModelPage
      title="Sampling"
      lead="Can a few students speak for a school?"
      tag={<>IB Foundations · Maths AA 4.1</>}
      about={
        <>
          <p>
            You can rarely ask everyone, so you ask a sample. If chance picks it, the mean is
            usually close to the truth, and closer the more people you ask. If you take whoever is
            easy to find, the mean can be wrong by the same amount every time. That is bias.
          </p>
          <p>
            Limits: the school is made up, so that the true mean is known. In a real survey you
            don’t know it, and people may also refuse to answer or not tell the truth.
          </p>
        </>
      }
    >
      <KitLab id="quant.foundations.sampling" />
    </ModelPage>
  );
}
