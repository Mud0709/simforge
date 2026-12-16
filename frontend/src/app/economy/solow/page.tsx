import type { Metadata } from "next";

import { archivo, fontVar } from "@/app/fonts/looks";
import "@/app/looks/city.css";
import { SolowLab } from "@/components/SolowLab";

export const metadata: Metadata = { title: "Solow growth model" };

/** The Solow page's own look, "the skyline" (docs/DESIGN.md, "One look per page"). */
export default function SolowPage() {
  return (
    <div className="paper-theme look-city">
      <style>{fontVar("--font-archivo", archivo)}</style>
      <SolowLab
        intro={
          <>
            <h1>Solow growth model</h1>
            <p>
              How much a country saves decides how much capital it builds, and so how much it can
              produce. Saved money is invested in machines and buildings, but those wear out and a
              growing workforce spreads them thinner. Capital settles where saving just covers both.
            </p>
          </>
        }
      />
    </div>
  );
}
