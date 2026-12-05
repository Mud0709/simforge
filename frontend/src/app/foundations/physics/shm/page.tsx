import type { Metadata } from "next";
import Link from "next/link";

import { FoundationsShmLab } from "@/components/FoundationsShmLab";

export const metadata: Metadata = { title: "Simple harmonic motion (IB)" };

export default function FoundationsShmPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </p>
        <h1>Simple harmonic motion</h1>
        <p>
          A mass on a spring or a pendulum: the acceleration always points back to the middle and
          grows with the distance, a = −ω²x. That fixes the period, whatever the amplitude. For HL,
          the phase angle and the steady trade between kinetic and potential energy. The pendulum
          also shows how good the small-angle approximation is.
        </p>
      </header>
      <FoundationsShmLab />
    </>
  );
}
