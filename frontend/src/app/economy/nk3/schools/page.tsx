import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3SchoolsLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Schools of thought" };

export default function Nk3SchoolsPage() {
  return (
    <ModelPage
      title="Schools of thought"
      lead="Run the same shock through three sets of assumptions and compare what follows."
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            The same unit shock runs under three fixed parameter sets. They differ only in a (how
            strongly spending reacts to the real rate) and κ (how fast prices react to the output
            gap). To explore around a set, type its values into the New Keynesian model&apos;s own
            page.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3SchoolsLab />
    </ModelPage>
  );
}
