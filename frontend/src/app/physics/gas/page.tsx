import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { GasLab } from "@/components/GasLab";

export const metadata: Metadata = { title: "Kinetic gas" };

export default function GasPage() {
  return (
    <ModelPage
      title="A gas of hard discs: pressure, temperature and speeds"
      words={["z", "atomicMass"]}
      lead="Where does pressure come from?"
      about={
        <>
          <p>
            Up to 200 perfectly bouncy discs move in a box, in straight lines between hits. Pressure
            is measured from the pushes they give the walls, and temperature from their mean kinetic
            energy. Hits between discs also share out the speeds, and every run compares those
            speeds with the law they should settle into.
          </p>
          <p>
            Limits: this gas is flat, so its pressure is a force per metre of wall and its numbers
            differ from a real gas in 3-D. The discs don&apos;t attract each other, and real gas
            atoms do.
          </p>
        </>
      }
    >
      <GasLab />
    </ModelPage>
  );
}
