import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Quantum physics" };

export default function Page() {
  return (
    <ModelPage
      title="Quantum physics"
      lead="Is light a wave or a stream of particles?"
      tag={<>IB Foundations · Physics E.2 HL</>}
      links={<Link href="/foundations/physics/interference">See light act as a wave</Link>}
      about={
        <>
          <p>
            Light makes interference patterns like a wave. But shine it on a metal and electrons
            only come out above a certain frequency, however bright the light is. Einstein’s
            explanation: light arrives in photons of energy hf, and one electron takes in one
            photon. In Compton scattering a photon even bounces off an electron like a ball and
            loses momentum. The other way round, electrons make diffraction patterns, with a
            wavelength <Maths text="λ = h ÷ p" />. So light and matter show both sides. Which one
            you see depends on the experiment.
          </p>
          <p>
            Limits: the photoelectric page gives the fastest electrons only, and in Compton
            scattering the electron is free and at rest.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.quantum" />
    </ModelPage>
  );
}
