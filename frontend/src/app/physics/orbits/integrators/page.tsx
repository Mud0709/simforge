import type { Metadata } from "next";
import Link from "next/link";

import { ModelPage } from "@/components/ModelPage";
import { IntegratorOrbitsLab } from "@/components/IntegratorOrbitsLab";

export const metadata: Metadata = { title: "Long-run integrator comparison" };

export default function OrbitIntegratorsPage() {
  return (
    <ModelPage
      title="Long-run integrator comparison"
      words={["symplectic", "rk4", "order", "au"]}
      lead="Which method keeps the planet in its orbit?"
      about={
        <>
          <p>
            The same orbit is stepped many times with four methods and fixed steps per orbit, and
            every step is compared with the exact orbit of the{" "}
            <Link href="/physics/orbits">two-body page</Link>. A method can stay on the right path
            and still run early or late: the phase error graph shows that. Runs that leave the orbit
            are stopped and say why.
          </p>
          <p>
            Limits: only two bodies, treated as points, and orbits up to eccentricity 0.9. The
            fitted slopes describe these runs; they are not proved.
          </p>
        </>
      }
    >
      <IntegratorOrbitsLab />
    </ModelPage>
  );
}
