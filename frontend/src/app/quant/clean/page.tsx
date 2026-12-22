import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CleanPanel } from "@/components/CleanPanel";

export const metadata: Metadata = { title: "Clean a dataset" };

export default function CleanPage() {
  return (
    <ModelPage
      title="Clean a dataset"
      lead="Build a list of cleaning steps and see exactly what each one changed."
      links={
        <>
          <Link href="/quant/datasets">Choose a dataset</Link>
          <Link href="/quant/explore" data-testid="clean-to-explore">
            Explore the cleaned table
          </Link>
        </>
      }
      about={
        <>
          <p>
            A recipe is an ordered list of named steps applied to the original file every time, so
            the cleaned table can always be rebuilt and each change checked. The file itself is
            never edited. Every other Quant page uses the recipe you build here.
          </p>
        </>
      }
      foldAbout
    >
      <CleanPanel />
    </ModelPage>
  );
}
