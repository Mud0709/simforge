import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Background count and decay chains" };

export default function Page() {
  return (
    <ModelPage
      title="Background count and decay chains"
      lead="What else is decaying?"
      tag={<>IB Foundations · Physics E.3</>}
      about={
        <>
          <p>
            A detector always counts some radiation from its surroundings, and that must be taken
            away before you look for a half-life. In a decay chain the daughter is radioactive as
            well, so its number first grows and then falls.
          </p>
          <p>Limits: the curves are averages. Real counts scatter about them.</p>
        </>
      }
    >
      <KitLab id="physics.foundations.background" />
    </ModelPage>
  );
}
