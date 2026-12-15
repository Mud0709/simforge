import type { Metadata } from "next";

import { OscillatorLab } from "@/components/OscillatorLab";

export const metadata: Metadata = { title: "Harmonic oscillator" };

export default function OscillatorPage() {
  return (
    <>
      <header className="page-header">
        <h1>Harmonic oscillator: a mass on a spring</h1>
      </header>
      <OscillatorLab />
    </>
  );
}
