import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/PageHeader";
import { Nk3MonteCarloLab } from "@/components/Nk3Studies";
import { GUIDES } from "@/lib/workspace/guides";

export const metadata: Metadata = { title: "Monte Carlo" };

export default function Nk3MonteCarloPage() {
  return (
    <>
      <PageHeader
        title="Monte Carlo"
        lead="Hit the economy with random shocks every period and see how widely its paths spread."
        guide={GUIDES.nk3MonteCarlo}
        links={
          <>
            <Link href="/economy/nk3">Back to the New Keynesian model</Link>
          </>
        }
      >
        <p>
          Random shocks hit the economy every period: each is e_t = ρ e_(t−1) + σ η_t with a fresh
          normal draw η_t. Many paths start from the steady state. The fan shows where the paths
          spread (Monte Carlo estimates, which change with the seed), and the dashed lines show the
          exact 90% band the model implies.
        </p>
      </PageHeader>
      <Nk3MonteCarloLab />
    </>
  );
}
