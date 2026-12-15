import type { Metadata } from "next";

import { OscillatorLab } from "@/components/OscillatorLab";

export const metadata: Metadata = { title: "Harmonic oscillator" };

export default function OscillatorPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>A mass on a spring</h1>
      </header>
      <OscillatorLab />
    </div>
  );
}
