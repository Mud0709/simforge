import type { Metadata } from "next";

import { bodoni, fontVar } from "@/app/fonts/looks";
import "@/app/looks/pond.css";
import { MultiplierLab } from "@/components/MultiplierLab";

export const metadata: Metadata = { title: "Multiplier model" };

/** The multiplier page's own look, "ripples" (docs/DESIGN.md, "One look per page"). */
export default function MultiplierPage() {
  return (
    <div className="paper-theme look-pond">
      <style>{fontVar("--font-bodoni", bodoni)}</style>
      <MultiplierLab
        intro={
          <>
            <h1>Multiplier model</h1>
            <p>
              Extra government spending becomes income for someone, who spends part of it, and that
              becomes income for someone else. Adding every round gives a rise in real GDP larger
              than the original spending: the multiplier effect.
            </p>
          </>
        }
      />
    </div>
  );
}
