import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3MonteCarloLab } from "@/components/Nk3Studies";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Monte Carlo" };

export default function Nk3MonteCarloPage() {
  return (
    <ModelPage
      title="Monte Carlo"
      words={["logPoints", "phillips", "okun", "rateSensitivity", "rule"]}
      lead="How wrong could a forecast be?"
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            Random shocks hit the economy every period: each is{" "}
            <Maths text={"e_t = ρ e_{t−1} + σ η_t"} /> with a fresh normal draw{" "}
            <Maths text={"η_t"} />. Many paths start from the steady state. The fan shows where the
            paths spread (Monte Carlo estimates, which change with the seed), and the dashed lines
            show the exact 90% band the model implies.
          </p>
          <p>
            Limits: you choose the size of the shocks, it is not measured from data. Real crises are
            bigger and come in clusters, so a real forecast needs a wider band than this.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3MonteCarloLab />
    </ModelPage>
  );
}
