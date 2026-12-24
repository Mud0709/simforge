import type { Metadata } from "next";

import { LabIndex } from "@/components/LabIndex";
import { LAB_ABOUT } from "@/lib/nav/menus";

export const metadata: Metadata = { title: "Economics" };

export default function EconomyPage() {
  return <LabIndex menu="Economics" about={LAB_ABOUT.Economics} />;
}
