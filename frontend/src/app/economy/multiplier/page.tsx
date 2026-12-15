import type { Metadata } from "next";

import { MultiplierLab } from "@/components/MultiplierLab";

export const metadata: Metadata = { title: "Multiplier model" };

export default function MultiplierPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>Multiplier model</h1>
        <p className="pg-lead">
          When the government spends one more unit, it becomes someone&apos;s income, and they spend
          part of it. Add up the rounds and output rises by more than the first unit.
        </p>
      </header>
      <MultiplierLab />
    </div>
  );
}
