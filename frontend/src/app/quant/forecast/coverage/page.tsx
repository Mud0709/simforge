import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { ForecastCoverageLab } from "@/components/ForecastLab";

export const metadata: Metadata = { title: "Testing forecast intervals" };

export default function ForecastCoveragePage() {
  return (
    <ModelPage  title="Testing forecast intervals" words={["coverage", "ar"]} lead="How often does the interval catch the future?" links={<><Link href="/quant/forecast">Back to forecasting</Link></>}
      about={<><p>Each series is simulated from a known rule, so what happened next is known. The share of intervals that contain it is the coverage, and it should be close to the level the interval states. No dataset is needed.</p><p>Limits: only two kinds of series are simulated, a random walk and an AR(1), both with normal random shocks. Real series can break those rules, and then an interval can miss more often.</p></>}
      foldAbout
    >
      <ForecastCoverageLab />
    </ModelPage>
  );
}
