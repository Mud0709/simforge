import type { Metadata } from "next";
import Link from "next/link";

import { DragComparisonLab } from "@/components/DragComparisonLab";
import { ModelPage } from "@/components/ModelPage";

export const metadata: Metadata = { title: "Two kinds of air drag" };

export default function DragComparisonPage() {
  return (
    <ModelPage
      title="Two kinds of air drag"
      lead="Does it matter which kind of air drag you use?"
      links={<Link href="/physics/projectile/quadratic-drag">Real air on its own page</Link>}
      about={
        <>
          <p>
            Drag can be modelled as growing with speed or with speed squared. Speed squared fits
            balls in air. Growing with speed fits tiny or very slow things, and it is easier to
            solve. To compare them fairly, both start with the same drag at launch.
          </p>
          <p>
            Limits: no wind, spin or lift, and the air is the same at every height. Matching the
            drag at launch is a choice: matching it at another speed would move the paths.
          </p>
        </>
      }
    >
      <DragComparisonLab />
    </ModelPage>
  );
}
