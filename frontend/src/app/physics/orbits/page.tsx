import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { OrbitsLab } from "@/components/OrbitsLab";

export const metadata: Metadata = { title: "Two-body orbits" };

export default function OrbitsPage() {
  return (
    <ModelPage
      title="Two-body orbits"
      words={["eccentricity", "au"]}
      lead="What decides the shape of an orbit?"
      links={<Link href="/physics/orbits/integrators">See how solvers drift from this orbit</Link>}
      about={
        <>
          <p>
            Two bodies pull on each other with Newton&apos;s law of gravitation. You set where body
            2 starts and how fast it moves, as seen from body 1. The model works out the size, shape
            and period of the orbit, then solves Kepler&apos;s equation to find where the bodies are
            at each moment. Both of them go round their shared centre of mass.
          </p>
          <p>
            Limits: the bodies are points, so they can pass closer than real planets could without
            crashing. No other bodies pull on them, and a start fast enough to escape is refused.
          </p>
        </>
      }
    >
      <OrbitsLab />
    </ModelPage>
  );
}
