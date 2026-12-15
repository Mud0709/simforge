import type { Metadata } from "next";

import { MultiplierLab } from "@/components/MultiplierLab";

export const metadata: Metadata = { title: "Multiplier model" };

export default function MultiplierPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Multiplier model</h1>
        <p className="pg-lead">
          Extra government spending becomes income for someone, who spends part of it, and that
          becomes income for someone else. Adding every round gives a rise in real GDP larger than
          the original spending: the multiplier effect.
        </p>
      </header>
      <MultiplierLab />
    </div>
  );
}
