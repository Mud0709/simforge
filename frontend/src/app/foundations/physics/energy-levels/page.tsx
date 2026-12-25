import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Energy levels" };

export default function Page() {
  return (
    <ModelPage
      title="Energy levels"
      lead="Why does a gas glow in only a few colours?"
      tag={<>IB Foundations · Physics E.1</>}
      links={<Link href="/foundations/physics/gold-foil">See how the nucleus was found</Link>}
      about={
        <>
          <p>
            An electron in an atom can only have certain energies. When it falls from a higher level
            to a lower one, the atom gives off a photon that carries exactly the difference: E = hf.
            So each jump has its own colour, and each element its own pattern of lines. The same
            colours are missing when white light has passed through the cool gas.
          </p>
          <p>
            Limits: Bohr’s model gives hydrogen’s energies very well, but fails for atoms with more
            electrons. The circles are a picture. A real electron has no path.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.levels" />
    </ModelPage>
  );
}
