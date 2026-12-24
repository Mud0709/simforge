import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Shared resources" };

export default function Page() {
  return (
    <ModelPage
      title="Shared resources"
      lead="Why do shared fish run low?"
      tag={<>IB Foundations · Economics 2.8</>}
      about={
        <>
          <p>
            Fish in the open sea belong to nobody, and each fish can be caught only once. A boat
            owner counts what the boat catches, but not that everyone else will catch less. So more
            boats come than is good for all of them together. Economists call this the tragedy of
            the commons.
          </p>
          <p>
            Limits: one kind of fish, boats that are all alike, and rules that everyone obeys. Real
            groups sometimes manage a shared resource well by themselves, without licences or taxes.
          </p>
        </>
      }
    >
      <KitLab id="economy.foundations.commons" />
    </ModelPage>
  );
}
