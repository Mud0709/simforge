import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { OscillatorIntegratorLab } from "@/components/OscillatorIntegratorLab";

export const metadata: Metadata = { title: "Oscillator integrators" };

export default function OscillatorIntegratorsPage() {
  return (
    <ModelPage
      title="Do symplectic integrators keep the energy?"
      words={["symplectic", "rk4", "order"]}
      lead="Which methods keep the energy right?"
      about={
        <>
          <p>
            Forward Euler, RK4, symplectic Euler and velocity Verlet, written from scratch,
            integrate the undamped <Link href="/physics/oscillator">oscillator</Link>. Over one
            period the error of each shrinks as <i>h</i>
            <sup>p</sup>. Over many periods, if the step is short enough, the two symplectic methods
            keep the energy within a fixed band, Euler gains energy and RK4 slowly loses it.
          </p>
          <p>
            Limits: this is a perfect spring with no friction, so any change in energy is the
            method&apos;s mistake. Other problems can rank the methods differently.
          </p>
        </>
      }
    >
      <OscillatorIntegratorLab />
    </ModelPage>
  );
}
