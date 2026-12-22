import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsKinematicsLab } from "@/components/FoundationsKinematicsLab";

export const metadata: Metadata = { title: "Kinematics and motion graphs (IB)" };

export default function FoundationsKinematicsPage() {
  return (
    <ModelPage
      title="Kinematics and motion graphs"
      lead="What do the motion graphs tell you?"
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            On a line, the object has a constant acceleration, so its v-t graph is straight. The
            gradient of the s-t graph is the velocity, the gradient of the v-t graph is the
            acceleration, and the area under the v-t graph is the displacement. A projectile does
            two motions at once: steady sideways, and accelerating downwards.
          </p>
          <p>
            Limits: the object is a single point, and g is the same everywhere. The
            projectile&apos;s numbers leave out air resistance; the path with drag uses a simple
            rule, F = −bv, and is only there to compare shapes.
          </p>
        </>
      }
    >
      <FoundationsKinematicsLab />
    </ModelPage>
  );
}
