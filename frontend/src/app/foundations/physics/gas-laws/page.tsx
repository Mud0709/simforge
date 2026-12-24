import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "The gas laws" };

export default function Page() {
  return (
    <ModelPage
      title="The gas laws"
      lead="What happens when you squeeze or heat a gas?"
      tag={<>IB Foundations · Physics B.3</>}
      about={
        <>
          <p>
            A gas pushes on its box because its particles keep hitting the walls. Squeeze it and
            they hit more often. Heat it and they hit harder and more often. Keep one quantity the
            same to see how the other two are linked.
          </p>
          <p>
            Limits: an ideal gas, whose particles have no size and do not attract each other. Real
            gases follow this closely unless they are very cold or very compressed.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.gas_laws" />
    </ModelPage>
  );
}
