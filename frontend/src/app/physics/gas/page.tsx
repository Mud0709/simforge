import type { Metadata } from "next";

import { GasLab } from "@/components/GasLab";

export const metadata: Metadata = { title: "Kinetic gas" };

export default function GasPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>A gas of hard discs</h1>
        <p className="pg-lead">
          Sixty hard discs bounce around a box. Their bounces on the walls make the pressure, and
          their average kinetic energy is the temperature. Hard means they never overlap or squash,
          and smooth means they have no spin or friction when they collide.
        </p>
      </header>
      <GasLab />
    </div>
  );
}
