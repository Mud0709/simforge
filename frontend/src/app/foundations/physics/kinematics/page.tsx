import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { FoundationsKinematicsLab } from "@/components/FoundationsKinematicsLab";

export const metadata: Metadata = { title: "Kinematics and motion graphs (IB)" };

export default function FoundationsKinematicsPage() {
  return (
    <ModelPage
      title="Kinematics and motion graphs"
      lead="Move something with a steady acceleration and read its graphs, or launch a projectile."
      tag={
        <>
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </>
      }
      about={
        <>
          <p>
            Constant acceleration on a line: the displacement, velocity and acceleration graphs, and
            how the gradient of one and the area under another link them. Then a projectile, whose
            horizontal and vertical motions run independently: steady across, accelerating down.
          </p>
        </>
      }
    >
      <FoundationsKinematicsLab />
    </ModelPage>
  );
}
