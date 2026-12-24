import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { Nk3SchoolsLab } from "@/components/Nk3Studies";

export const metadata: Metadata = { title: "Schools of thought" };

export default function Nk3SchoolsPage() {
  return (
    <ModelPage
      title="Schools of thought"
      words={["logPoints", "phillips", "rateSensitivity", "rule"]}
      lead="Does the answer depend on which school you ask?"
      links={
        <>
          <Link href="/economy/nk3">Back to the New Keynesian model</Link>
        </>
      }
      about={
        <>
          <p>
            The same shock of size 1 runs under three fixed sets of assumptions. They differ only in
            a (how strongly spending reacts to the real rate) and κ (how fast prices react to the
            output gap). To change a set, type its values into the New Keynesian model&apos;s own
            page.
          </p>
          <p>
            Limits: each school is cut down to two numbers, chosen to show its ideas and not
            estimated from data. Every set uses the same central bank rule and backward-looking
            expectations, which New Classical economists would not accept.
          </p>
        </>
      }
      foldAbout
    >
      <Nk3SchoolsLab />
    </ModelPage>
  );
}
