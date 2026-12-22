import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3SensitivityLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Sensitivity" };

export default function Nk3SensitivityPage() {
  return (
    <ModelPage
      title="Sensitivity"
      lead="Nudge each parameter in turn and see which one the outcome depends on most."
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            The tornado moves each parameter by ±δ with the others held at their values, and ranks
            them by how much the outcome changes. The sweep moves one parameter across a range. This
            is one at a time: effects that need two parameters to move together stay hidden.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3SensitivityLab />
    </ModelPage>
  );
}
