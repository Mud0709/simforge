import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3ImpulseLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Impulse responses" };

export default function Nk3ImpulsePage() {
  return (
    <ModelPage
      title="Impulse responses"
      words={[
        "logPoints",
        "sacrificeRatio",
        "phillips",
        "okun",
        "persistence",
        "rateSensitivity",
        "rule",
      ]}
      lead="How long does a shock last?"
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            One shock of size 1 starts at period 1, with nothing else going on. The graphs show how
            far output, inflation, the real rate and unemployment move after it. The model is
            linear, so a shock of size A gives A times these responses. The half-life is the number
            of periods from the peak until no more than half of it is left.
          </p>
          <p>
            Limits: the half-life is measured inside the periods you run, so a short run can miss
            it. It belongs to this model and these settings, not to a real economy.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3ImpulseLab />
    </ModelPage>
  );
}
