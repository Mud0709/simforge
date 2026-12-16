import type { Metadata } from "next";

import { barlowCondensed, fontVar } from "@/app/fonts/looks";
import "@/app/looks/board.css";
import { AdAsLab } from "@/components/AdAsLab";

export const metadata: Metadata = { title: "AD-AS model" };

/** The AD-AS page's own look, "the departure board" (docs/DESIGN.md, "One look per page"). */
export default function AdAsPage() {
  return (
    <div className="paper-theme look-board">
      <style>{fontVar("--font-condensed", barlowCondensed)}</style>
      <AdAsLab
        intro={
          <>
            <h1>AD-AS model</h1>
            <p>
              Pick a shock and watch the economy leave its starting point, where output is at
              potential. Output always returns to potential. Prices end up higher after a lasting
              demand or money shock, and back where they started after a one-off cost shock.
            </p>
          </>
        }
      />
    </div>
  );
}
