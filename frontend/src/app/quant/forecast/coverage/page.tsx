import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { ForecastCoverageLab } from "@/components/ForecastLab";

export const metadata: Metadata = { title: "Testing forecast intervals" };

export default function ForecastCoveragePage() {
  return (
    <ModelPage  title="Can you trust a forecast interval?" lead="Simulate many series, forecast each one, and count how often the interval catches the future." links={<><Link href="/quant/forecast">Back to forecasting</Link></>}
      about={<>        <p>Each series is simulated from a known rule, so what really happened next is known. The share of intervals that contain it is the coverage, and it should be close to the level the interval states. It needs no dataset.</p></>}
      foldAbout
    >
      <ForecastCoverageLab />
    </ModelPage>
  );
}
