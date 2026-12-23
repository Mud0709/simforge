import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { CleanPanel } from "@/components/CleanPanel";

export const metadata: Metadata = { title: "Clean a dataset" };

export default function CleanPage() {
  return (
    <ModelPage
      title="Clean a dataset"
      lead="What does cleaning change in your data?"
      links={
        <>
          <Link href="/quant/datasets">Choose a dataset</Link>
          <Link href="/quant/explore" data-testid="clean-to-explore">
            Plot the cleaned table
          </Link>
        </>
      }
      about={
        <>
          <p>
            A recipe is a list of cleaning steps, run in order on the original file. The file itself
            is never edited, so you can change a step and start again from the same data. The other
            pages that use your dataset run this recipe first.
          </p>
          <p>
            Limits: the page does what your steps say and can&apos;t tell whether they are a good
            idea. Dropping rows or filling cells can shift every average you work out later.
          </p>
        </>
      }
      foldAbout
    >
      <CleanPanel />
    </ModelPage>
  );
}
