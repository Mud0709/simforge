import type { Metadata } from "next";

import { AdAsLab } from "@/components/AdAsLab";

export const metadata: Metadata = { title: "AD-AS model" };

export default function AdAsPage() {
  return (
    <div className="paper-theme">
      <header className="paper-header">
        <h1>AD-AS model</h1>
        <p className="pg-lead">
          Pick a shock and watch the economy leave its starting point, where output is at potential.
          Output always returns to potential. Prices end up higher after a lasting demand or money
          shock, and back where they started after a one-off cost shock.
        </p>
      </header>
      <AdAsLab />
    </div>
  );
}
