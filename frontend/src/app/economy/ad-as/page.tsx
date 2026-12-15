import type { Metadata } from "next";

import { AdAsLab } from "@/components/AdAsLab";

export const metadata: Metadata = { title: "AD-AS model" };

export default function AdAsPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>AD-AS model</h1>
        <p className="pg-lead">
          Aggregate demand slopes down, and short-run aggregate supply slopes up. Hit the economy
          with a shock and watch output and prices move away from potential, then drift back.
        </p>
      </header>
      <AdAsLab />
    </div>
  );
}
