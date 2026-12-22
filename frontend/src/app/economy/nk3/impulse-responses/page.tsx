import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3ImpulseLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Impulse responses" };

export default function Nk3ImpulsePage() {
  return (
    <ModelPage
      title="Impulse responses"
      lead="Give the economy one shock and follow each gap as it fades."
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            One shock from the library, of size 1, starts at period 1 with every other shock
            switched off. The graphs show how far output, inflation, the real rate and unemployment
            move at each lag after it. The model is linear, so a shock of size A gives A times these
            responses. The table measures the peak, the half-life and the sacrifice ratio.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3ImpulseLab />
    </ModelPage>
  );
}
