import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { GasLab } from "@/components/GasLab";

export const metadata: Metadata = { title: "Kinetic gas" };

export default function GasPage() {
  return (
    <ModelPage
      title="A gas of hard discs: pressure, temperature and speeds"
      lead="Fill a box with moving discs and watch pressure and temperature come out of their collisions."
      about={
        <>
          <p>
            Up to 200 smooth, perfectly elastic discs move in a box. Each collision is found exactly
            from the discs&apos; straight-line motion, so there is no time step. Pressure comes from
            the impulses the discs give the walls, and temperature from their mean kinetic energy.
            Whatever speeds the discs start with, collisions spread them into the equilibrium law,
            which every run tests. Units are SI: masses in kg, lengths in m.
          </p>
        </>
      }
    >
      <GasLab />
    </ModelPage>
  );
}
