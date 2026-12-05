import type { Metadata } from "next";
import Link from "next/link";

import { FoundationsKinematicsLab } from "@/components/FoundationsKinematicsLab";

export const metadata: Metadata = { title: "Kinematics and motion graphs (IB)" };

export default function FoundationsKinematicsPage() {
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          <Link href="/foundations/physics">IB Foundations · Physics</Link>
        </p>
        <h1>Kinematics and motion graphs</h1>
        <p>
          Constant acceleration on a line: the displacement, velocity and acceleration graphs, and
          how the gradient of one and the area under another link them. Then a projectile, whose
          horizontal and vertical motions run independently: steady across, accelerating down.
        </p>
      </header>
      <FoundationsKinematicsLab />
    </>
  );
}
