import type { Metadata } from "next";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Two-source interference" };

export default function Page() {
  return (
    <ModelPage
      title="Two-source interference"
      lead="Where do two waves cancel?"
      tag={<>IB Foundations · Physics C.3</>}
      about={
        <>
          <p>
            Two waves that meet add up. Where one has travelled a whole number of wavelengths
            further, crest meets crest and the wave is strong. Half a wavelength more, and crest
            meets trough: they cancel. For light that makes bright and dark fringes, and for sound
            loud and quiet places.
          </p>
          <p>
            Limits: the two sources stay exactly in step and arrive equally strong, and nothing is
            reflected. In a real room, echoes fill in the quiet places.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.interference" />
    </ModelPage>
  );
}
