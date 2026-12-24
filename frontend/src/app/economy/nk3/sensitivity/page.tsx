import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3SensitivityLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Sensitivity" };

export default function Nk3SensitivityPage() {
  return (
    <ModelPage
      title="Sensitivity"
      words={[
        "spectralRadius",
        "sacrificeRatio",
        "phillips",
        "okun",
        "rule",
        "tornado",
        "rateSensitivity",
      ]}
      lead="Which setting matters most?"
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            The tornado graph moves each setting up and down by the same percentage, with the others
            left alone, and ranks them by how much the result changes. The sweep moves one setting
            across a whole range.
          </p>
          <p>
            Limits: the ranking holds near the settings you start from and can change elsewhere.
            Moving one setting at a time also misses effects that need two to move together.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3SensitivityLab />
    </ModelPage>
  );
}
