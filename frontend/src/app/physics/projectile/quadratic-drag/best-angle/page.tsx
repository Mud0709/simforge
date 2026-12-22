import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { QuadraticAngleSweepLab } from "@/components/QuadraticAngleSweepPanel";

export const metadata: Metadata = { title: "Best launch angle in real air" };

export default function QuadraticAngleSweepPage() {
  return (
    <ModelPage
      title="Best launch angle in real air"
      lead="Air resistance that grows with speed squared: which angle throws furthest now?"
      links={
        <>
          <Link href="/physics/projectile/quadratic-drag">Back to quadratic drag</Link>
          <Link href="/physics/projectile/best-angle">Best angle with linear drag</Link>
        </>
      }
      about={
        <>
          <p>
            Every launch angle is thrown with the same speed, height, mass and quadratic drag. This
            case has no exact solution, so each range is a numerical run, and the best angle carries
            an estimate of its accuracy. The dashed curve is the same throw with no drag, from the
            exact formula.
          </p>
        </>
      }
      foldAbout
    >
      <QuadraticAngleSweepLab />
    </ModelPage>
  );
}
