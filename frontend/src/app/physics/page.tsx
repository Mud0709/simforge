import type { Metadata } from "next";

import { LabIndex } from "@/components/LabIndex";
import { LAB_ABOUT } from "@/lib/nav/menus";

export const metadata: Metadata = { title: "Physics" };

export default function PhysicsPage() {
  return <LabIndex menu="Physics" about={LAB_ABOUT.Physics} />;
}
