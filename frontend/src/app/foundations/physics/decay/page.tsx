import type { Metadata } from "next";
import Link from "next/link";

import { DecayLab } from "@/components/DecayLab";

export const metadata: Metadata = { title: "Radioactive decay as a random process" };

export default function DecayPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link> · E.3
        </p>
        <h1>Radioactive decay as a random process</h1>
        <p>
          Every nucleus has the same chance to decay in each moment, and nobody can say which one
          goes next. Run the same sample several times: each run is different, yet together they
          follow the smooth exponential, and the half-life you read off a graph is only an estimate.
          The model shows that decay is random; it cannot show that it is spontaneous.
        </p>
      </header>
      <DecayLab />
    </>
  );
}
