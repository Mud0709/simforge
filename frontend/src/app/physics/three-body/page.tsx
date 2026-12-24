import type { Metadata } from "next";

import { ModelPage } from "@/components/ModelPage";
import { ThreeBodyLab } from "@/components/ThreeBodyLab";

export const metadata: Metadata = { title: "Three stars, one path" };

export default function ThreeBodyPage() {
  return (
    <ModelPage
      title="Three stars, one path"
      lead="Can three stars chase each other round a figure eight?"
      about={
        <>
          <p>
            Two stars circle each other for ever. Three usually don&apos;t: their pulls on each
            other keep changing, and in most cases one is thrown out. This is one of the exceptions.
            Three equal stars follow each other along the same figure eight, a third of a loop
            apart.
          </p>
          <p>
            Cristopher Moore found this path with a computer in 1993. Alain Chenciner and Richard
            Montgomery proved in 2000 that it exists. No real stars are known to move this way.
          </p>
          <p>
            Limits: the stars are points that never touch, they move in a flat plane, and gravity is
            Newton&apos;s.
          </p>
        </>
      }
    >
      <ThreeBodyLab />
    </ModelPage>
  );
}
