import type { Metadata } from "next";

import { SolowLab } from "@/components/SolowLab";

export const metadata: Metadata = { title: "Solow growth model" };

export default function SolowPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Solow growth model</h1>
        <p className="pg-lead">
          How much a country saves decides how much capital it builds, and so how much it can
          produce. Saved money is invested in machines and buildings, but those wear out and a
          growing workforce spreads them thinner. Capital settles where saving just covers both.
        </p>
      </header>
      <SolowLab />
    </div>
  );
}
