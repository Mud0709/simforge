import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { AngleSweepLab } from "@/components/AngleSweepPanel";

export const metadata: Metadata = { title: "Best launch angle" };

export default function AngleSweepPage() {
  return (
    <ModelPage
      title="Best launch angle"
      words={["dragB"]}
      lead="Which angle throws furthest?"
      links={
        <>
          <Link href="/physics/projectile">Back to the projectile</Link>
          <Link href="/physics/projectile/quadratic-drag/best-angle">Best angle in real air</Link>
        </>
      }
      about={
        <>
          <p>
            Every launch angle from 0° to 90° is thrown with the same speed, height, mass and linear
            drag, and the range of each comes from the exact solution. With no air, from ground
            level, the best angle is 45°. Launching from a height lowers it, and so does drag.
          </p>
          <p>
            Limits: this kind of drag suits small, slow objects. For a real ball, use the page for
            the best angle in real air.
          </p>
        </>
      }
      foldAbout
    >
      <AngleSweepLab />
    </ModelPage>
  );
}
