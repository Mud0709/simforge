import type { Metadata } from "next";

import { LabIndex } from "@/components/LabIndex";
import { LAB_ABOUT } from "@/lib/nav/menus";

export const metadata: Metadata = { title: "Quant" };

export default function QuantPage() {
  return <LabIndex menu="Quant" about={LAB_ABOUT.Quant} />;
}
