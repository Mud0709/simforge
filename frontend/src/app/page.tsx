import Link from "next/link";

type LabCard = { name: string; href: string | null; status: string; description: string };

const MODULES: readonly LabCard[] = [
  {
    name: "Physics Lab",
    href: "/physics/projectile",
    status: "Projectiles with linear or quadratic drag, and an integrator comparison",
    description:
      "Launch a projectile with air resistance and see how far it goes. With linear drag the " +
      "path has an exact formula, and the simulation is compared with it.",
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
    status: "IB Physics, Economics and Maths (statistics) modules",
    description:
      "Shorter simulations for IB Physics, Economics and Maths. Each one marks which parts are " +
      "in the IB guide and which go further.",
  },
  {
    name: "Economy Lab",
    href: "/economy/solow",
    status: "Solow growth, the multiplier, AD-AS and a New Keynesian model",
    description:
      "Change saving, government spending, taxes or the central bank's interest-rate rule, and " +
      "watch output, inflation and unemployment respond over time.",
  },
  {
    name: "Quant Research Lab",
    href: "/quant/datasets",
    status: "Datasets, regression, correlation, time series, forecasting and backtesting",
    description:
      "Load a CSV and explore it, fit a regression, forecast a series, or backtest a simple " +
      "trading rule and see how easily a lucky rule fools you.",
  },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Physics, economics and data models you can take apart</h1>
        <p>
          Change an input and run the model. Each page lists its assumptions and units, and where an
          exact answer exists the result is compared with it.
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
