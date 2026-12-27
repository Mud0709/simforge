import type { Metadata } from "next";
import Link from "next/link";

import { KitLab } from "@/components/KitLab";
import { ModelPage } from "@/components/ModelPage";
import { Maths } from "@/components/Maths";

export const metadata: Metadata = { title: "Thermodynamics" };

export default function Page() {
  return (
    <ModelPage
      title="Thermodynamics"
      lead="How much of the heat can become work?"
      tag={<>IB Foundations · Physics B.4 HL</>}
      links={<Link href="/foundations/physics/gas-laws">Start with the gas laws</Link>}
      about={
        <>
          <p>
            Heat given to a gas can do two things: warm it, or push the piston. That is the first
            law, Q = ΔU + W, and the work is the area under the curve. To go on for ever, an engine
            has to bring the gas back to where it started, and for that it must give some heat away
            to something colder. The second law says why: the entropy of an isolated system never
            falls. So even the best engine, Carnot’s, turns only <Maths text="1 − T_cold ÷ T_hot" />{" "}
            of the heat into work.
          </p>
          <p>
            Limits: the gas is ideal and monatomic, and the changes are slow and without friction.
            Real engines are always less efficient.
          </p>
        </>
      }
    >
      <KitLab id="physics.foundations.thermodynamics" />
    </ModelPage>
  );
}
