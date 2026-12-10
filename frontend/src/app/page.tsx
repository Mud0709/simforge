import Link from "next/link";

type LabCard = { name: string; href: string | null; status: string; description: string };

const MODULES: readonly LabCard[] = [
  {
    name: "Physics Lab",
    href: "/physics/projectile",
    status: "Projectile models (linear and quadratic drag) and integrator study available",
    description:
      "Simulate motion, collisions, energy transfer and orbital mechanics. Adjust parameters, " +
      "compare numerical results with theoretical predictions, and graph the outcomes.",
  },
  {
    name: "Oscillators",
    href: "/physics/oscillator",
    status: "Simple, damped and driven oscillators available",
    description:
      "A mass on a spring: simple harmonic motion, damping and resonance, checked against " +
      "the exact solution.",
  },
  {
    name: "Collisions",
    href: "/physics/collisions",
    status: "On a line and discs in a box available",
    description:
      "Blocks on a line, or discs in a box, with a coefficient of restitution: exact motion " +
      "between collisions, with momentum and energy bookkeeping.",
  },
  {
    name: "Two-body orbits",
    href: "/physics/orbits",
    status: "Two bodies under gravity available",
    description:
      "Planets, moons, comets and binary stars: the orbit's shape and period from the starting " +
      "state, with energy and angular momentum checked on every run.",
  },
  {
    name: "Kinetic gas",
    href: "/physics/gas",
    status: "Up to 200 hard discs available",
    description:
      "Pressure from wall impacts, temperature from kinetic energy, and the spread of speeds " +
      "tested against the exact law for a finite gas.",
  },
  {
    name: "Long-run orbit integrators",
    href: "/physics/orbits/integrators",
    status: "Four methods over many orbits available",
    description:
      "Euler, RK4, symplectic Euler and velocity Verlet on the same orbit, with energy, " +
      "angular-momentum and phase errors against the exact orbit.",
  },
  {
    name: "IB Foundations",
    href: "/foundations",
    status: "IB Physics momentum and collisions available",
    description:
      "Simpler simulations matched to the IB Diploma syllabus, kept apart from the main labs, " +
      "each marking what the guide requires and what goes beyond it.",
  },
  {
    name: "Economy Lab",
    href: "/economy/solow",
    status: "Solow growth model available",
    description:
      "Experiment with interest rates, taxes, government spending and supply shocks. Observe " +
      "their effects on inflation, output and unemployment over time.",
  },
  {
    name: "Quant Research Lab",
    href: "/quant/datasets",
    status: "CSV import and dataset profile available",
    description:
      "Import datasets, fit statistical models, test hypotheses, examine uncertainty and run " +
      "reproducible experiments on historical data.",
  },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Simulation you can check.</h1>
        <p>
          Every SimForge model states its assumptions and units, validates its inputs, and is tested
          against analytical results wherever they exist.
        </p>
      </section>
      <ul className="modules">
        {MODULES.map((m) => (
          <li key={m.name} className="card module">
            <h2>{m.name}</h2>
            <p>{m.description}</p>
            {m.href ? (
              <Link className="button" href={m.href}>
                Open {m.name}
              </Link>
            ) : (
              <span className="badge">{m.status}</span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
