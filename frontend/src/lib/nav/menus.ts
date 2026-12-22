/** The main navigation (Phase 7.1): five top-level items, each lab a menu grouped by topic. */
export type NavLink = { href: string; label: string };
export type NavGroup = { heading: string; links: NavLink[] };
export type NavMenu = { label: string; groups: NavGroup[] };

export const MENUS: NavMenu[] = [
  {
    label: "Physics",
    groups: [
      {
        heading: "Motion",
        links: [
          { href: "/physics/projectile", label: "Projectile" },
          { href: "/physics/projectile/best-angle", label: "Best launch angle" },
          { href: "/physics/projectile/quadratic-drag", label: "Quadratic drag" },
          {
            href: "/physics/projectile/quadratic-drag/best-angle",
            label: "Best angle in real air",
          },
          { href: "/physics/projectile/integrators", label: "Integrators" },
        ],
      },
      {
        heading: "Oscillations",
        links: [
          { href: "/physics/oscillator", label: "Oscillators" },
          { href: "/physics/oscillator/resonance", label: "Resonance curve" },
          { href: "/physics/oscillator/integrators", label: "Oscillator integrators" },
        ],
      },
      {
        heading: "Collisions and gases",
        links: [
          { href: "/physics/collisions", label: "Collisions" },
          { href: "/physics/collisions/discs", label: "Discs in a box" },
          { href: "/physics/gas", label: "Gas" },
        ],
      },
      {
        heading: "Fields",
        links: [
          { href: "/physics/orbits", label: "Orbits" },
          { href: "/physics/orbits/integrators", label: "Orbit integrators" },
        ],
      },
    ],
  },
  {
    label: "Economics",
    groups: [
      {
        heading: "Macroeconomics",
        links: [
          { href: "/economy/solow", label: "Solow growth" },
          { href: "/economy/multiplier", label: "Multiplier" },
          { href: "/economy/ad-as", label: "AD-AS" },
        ],
      },
      {
        heading: "New Keynesian model",
        links: [
          { href: "/economy/nk3", label: "NK model" },
          { href: "/economy/nk3/impulse-responses", label: "Impulse responses" },
          { href: "/economy/nk3/schools", label: "Schools of thought" },
          { href: "/economy/nk3/monte-carlo", label: "Monte Carlo" },
          { href: "/economy/nk3/sensitivity", label: "Sensitivity" },
        ],
      },
    ],
  },
  {
    label: "Quant",
    groups: [
      {
        heading: "Data",
        links: [
          { href: "/quant/datasets", label: "Datasets" },
          { href: "/quant/clean", label: "Clean" },
          { href: "/quant/explore", label: "Explore" },
        ],
      },
      {
        heading: "Statistics",
        links: [
          { href: "/quant/correlation", label: "Correlation" },
          { href: "/quant/correlation/coverage", label: "Correlation intervals" },
          { href: "/quant/regression", label: "Regression" },
          { href: "/quant/regression/coverage", label: "Regression intervals" },
        ],
      },
      {
        heading: "Time series",
        links: [
          { href: "/quant/series", label: "Series" },
          { href: "/quant/forecast", label: "Forecast" },
          { href: "/quant/forecast/coverage", label: "Forecast intervals" },
        ],
      },
      {
        heading: "Backtesting",
        links: [
          { href: "/quant/backtest", label: "Backtest" },
          { href: "/quant/backtest/out-of-sample", label: "Out of sample" },
          { href: "/quant/backtest/sharpe-coverage", label: "Sharpe ratio intervals" },
          { href: "/quant/overfitting", label: "Overfitting" },
        ],
      },
    ],
  },
  {
    label: "IB Foundations",
    groups: [
      {
        heading: "By subject",
        links: [
          { href: "/foundations", label: "All IB modules" },
          { href: "/foundations/physics", label: "IB Physics" },
          { href: "/foundations/economy", label: "IB Economics" },
          { href: "/foundations/quant", label: "IB Maths: data" },
        ],
      },
    ],
  },
];

/** The fifth item, a plain link. */
export const EXPERIMENTS: NavLink = { href: "/experiments", label: "Experiments" };

/** The menu holding the current page, if any. */
export function currentMenu(pathname: string): string | null {
  for (const m of MENUS) {
    if (
      m.groups.some((g) =>
        g.links.some((l) => pathname === l.href || pathname.startsWith(l.href + "/")),
      )
    )
      return m.label;
  }
  return null;
}
