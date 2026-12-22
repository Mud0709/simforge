import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { OrbitsLab } from "@/components/OrbitsLab";

export const metadata: Metadata = { title: "Two-body orbits" };

export default function OrbitsPage() {
  return (
    <>
      <PageHeader
        title="Two-body orbits"
        lead="Give two bodies a starting position and speed, and watch the orbit they settle into."
      >
        <p>
          Two point masses pull on each other with Newton&apos;s law of gravitation. Give the
          relative position and velocity of body 2 seen from body 1: the model finds the shape of
          the orbit (semi-major axis, eccentricity, period) and solves Kepler&apos;s equation at
          each sample time, with no time step. Both bodies move on ellipses about the barycentre,
          and every run checks that energy and angular momentum stay constant. To see how
          step-by-step solvers drift from this exact orbit, open the{" "}
          <Link href="/physics/orbits/integrators">long-run integrator comparison</Link>.
        </p>
      </PageHeader>
      <OrbitsLab />
    </>
  );
}
