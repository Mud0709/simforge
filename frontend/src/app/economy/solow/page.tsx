import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader";
import { SolowLab } from "@/components/SolowLab";
import { GUIDES } from "@/lib/workspace/guides";

export const metadata: Metadata = { title: "Solow growth model" };

export default function SolowPage() {
  return (
    <>
      <PageHeader
        title="Solow growth model"
        lead="Change how much a country saves and watch its economy grow towards a new level."
        guide={GUIDES.solow}
      >
        <p>
          How much a country saves determines how much capital it builds up, and so how much it can
          produce. Change the savings rate in a chosen year and watch the economy move to a new
          steady state. Every run compares a baseline with the policy scenario, in discrete annual
          time.
        </p>
      </PageHeader>
      <SolowLab />
    </>
  );
}
