import type { Metadata } from "next";

import { OrbitsLab } from "@/components/OrbitsLab";

export const metadata: Metadata = { title: "Two-body orbits" };

export default function OrbitsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Physics Lab</p>
        <h1>Two-body orbits</h1>
        <p>
          Two point masses pull on each other with Newton&apos;s law of gravitation. Give the
          relative position and velocity of body 2 seen from body 1: the model finds the shape of
          the orbit (semi-major axis, eccentricity, period) and solves Kepler&apos;s equation at
          each sample time, with no time step. Both bodies move on ellipses about the barycentre,
          and every run checks that energy and angular momentum stay constant.
        </p>
      </header>
      <OrbitsLab />
    </>
  );
}
