import {
  ECONOMICS_THEMES,
  MATHS,
  PHYSICS_THEMES,
  type Theme,
  themeId,
  themeLabel,
} from "./foundations";

/** The main navigation (Phase 7.1): five top-level items, each lab a menu grouped by topic. */
/** `question` is the one the page asks under its title; the home page and the guide list it. */
export type NavLink = { href: string; label: string; question?: string };
export type NavGroup = { heading: string; links: NavLink[] };
/** `index` is the lab's own page, which lists all of its simulations. */
export type NavMenu = { label: string; about: string; index: NavLink; groups: NavGroup[] };

/** What each lab is about, in one line. */
export const LAB_ABOUT = {
  Physics: "Things that fly, swing, collide and orbit.",
  Economics: "How economies react to saving, spending and interest rates.",
  Quant: "What a set of data can and can't tell you.",
} as const;

const parts = (page: string, themes: readonly Theme[]): NavLink[] =>
  themes.map((t) => ({ href: `${page}#${themeId(t)}`, label: themeLabel(t) }));

export const MENUS: NavMenu[] = [
  {
    label: "Physics",
    about: LAB_ABOUT.Physics,
    index: { href: "/physics", label: "All physics simulations" },
    groups: [
      {
        heading: "Motion",
        links: [
          {
            href: "/physics/projectile",
            label: "Projectile",
            question: "What makes a throw go further?",
          },
          {
            href: "/physics/projectile/best-angle",
            label: "Best launch angle",
            question: "Which angle throws furthest?",
          },
          {
            href: "/physics/projectile/quadratic-drag",
            label: "Quadratic drag",
            question: "How much does real air shorten a throw?",
          },
          {
            href: "/physics/projectile/quadratic-drag/best-angle",
            label: "Best angle in real air",
            question: "Which angle throws furthest in real air?",
          },
          {
            href: "/physics/projectile/drag-comparison",
            label: "Two kinds of drag",
            question: "Does it matter which kind of air drag you use?",
          },
          {
            href: "/physics/projectile/integrators",
            label: "Integrators",
            question: "How much does a smaller step help?",
          },
        ],
      },
      {
        heading: "Oscillations",
        links: [
          {
            href: "/physics/oscillator",
            label: "Oscillators",
            question: "What makes a swing die out?",
          },
          {
            href: "/physics/pendulum",
            label: "Pendulum",
            question: "Does a bigger swing take longer?",
          },
          {
            href: "/physics/oscillator/resonance",
            label: "Resonance curve",
            question: "How fast should you push to make it swing most?",
          },
          {
            href: "/physics/oscillator/integrators",
            label: "Oscillator integrators",
            question: "Which methods keep the energy right?",
          },
        ],
      },
      {
        heading: "Collisions and gases",
        links: [
          {
            href: "/physics/collisions",
            label: "Collisions",
            question: "What does a collision keep, and what does it lose?",
          },
          {
            href: "/physics/collisions/discs",
            label: "Discs in a box",
            question: "What does a collision keep, and what does it lose?",
          },
          {
            href: "/physics/collisions/pi",
            label: "Collisions that count π",
            question: "How can collisions count the digits of π?",
          },
          { href: "/physics/gas", label: "Gas", question: "Where does pressure come from?" },
        ],
      },
      {
        heading: "Fields",
        links: [
          {
            href: "/physics/orbits",
            label: "Orbits",
            question: "What decides the shape of an orbit?",
          },
          {
            href: "/physics/orbits/integrators",
            label: "Orbit integrators",
            question: "Which method keeps the planet in its orbit?",
          },
          {
            href: "/physics/three-body",
            label: "Three stars, one path",
            question: "Can three stars chase each other round a figure eight?",
          },
          {
            href: "/physics/charged-particle",
            label: "Charge in a magnetic field",
            question: "What sets the size and time of the circle?",
          },
        ],
      },
    ],
  },
  {
    label: "Economics",
    about: LAB_ABOUT.Economics,
    index: { href: "/economy", label: "All economics simulations" },
    groups: [
      {
        heading: "Macroeconomics",
        links: [
          {
            href: "/economy/solow",
            label: "Solow growth",
            question: "Can a country get rich just by saving more?",
          },
          {
            href: "/economy/multiplier",
            label: "Multiplier",
            question: "How far does extra spending spread?",
          },
          {
            href: "/economy/ad-as",
            label: "AD-AS",
            question: "Does a shock change output for good?",
          },
        ],
      },
      {
        heading: "New Keynesian model",
        links: [
          {
            href: "/economy/nk3",
            label: "NK model",
            question: "Can the central bank bring the economy back to normal?",
          },
          {
            href: "/economy/nk3/impulse-responses",
            label: "Impulse responses",
            question: "How long does a shock last?",
          },
          {
            href: "/economy/nk3/schools",
            label: "Schools of thought",
            question: "Does the answer depend on which school you ask?",
          },
          {
            href: "/economy/nk3/monte-carlo",
            label: "Monte Carlo",
            question: "How wrong could a forecast be?",
          },
          {
            href: "/economy/nk3/sensitivity",
            label: "Sensitivity",
            question: "Which setting matters most?",
          },
        ],
      },
    ],
  },
  {
    label: "Quant",
    about: LAB_ABOUT.Quant,
    index: { href: "/quant", label: "All quant simulations" },
    groups: [
      {
        heading: "Data",
        links: [
          { href: "/quant/datasets", label: "Datasets", question: "What is really in this file?" },
          {
            href: "/quant/clean",
            label: "Clean",
            question: "What does cleaning change in your data?",
          },
          {
            href: "/quant/explore",
            label: "Explore",
            question: "What should you know before you model this data?",
          },
        ],
      },
      {
        heading: "Statistics",
        links: [
          {
            href: "/quant/correlation",
            label: "Correlation",
            question: "Which columns move together?",
          },
          {
            href: "/quant/correlation/coverage",
            label: "Correlation intervals",
            question: "How often does a 95% interval contain the truth?",
          },
          {
            href: "/quant/regression",
            label: "Regression",
            question: "How much of the result does the line explain?",
          },
          {
            href: "/quant/regression/coverage",
            label: "Regression intervals",
            question: "Can you trust the error bars?",
          },
        ],
      },
      {
        heading: "Time series",
        links: [
          {
            href: "/quant/series",
            label: "Series",
            question: "Does this series wander off, or come back?",
          },
          { href: "/quant/forecast", label: "Forecast", question: "Which method forecasts best?" },
          {
            href: "/quant/forecast/coverage",
            label: "Forecast intervals",
            question: "How often does the interval catch the future?",
          },
        ],
      },
      {
        heading: "Backtesting",
        links: [
          {
            href: "/quant/backtest",
            label: "Backtest",
            question: "Does the rule beat simply holding?",
          },
          {
            href: "/quant/backtest/out-of-sample",
            label: "Out of sample",
            question: "Does the rule still work on prices it never saw?",
          },
          {
            href: "/quant/backtest/sharpe-coverage",
            label: "Sharpe ratio intervals",
            question: "How sure can you be of a Sharpe ratio?",
          },
          {
            href: "/quant/overfitting",
            label: "Overfitting",
            question: "Is the best rule good, or just lucky?",
          },
        ],
      },
    ],
  },
  {
    label: "IB Foundations",
    about: "Shorter simulations that follow the IB guide.",
    index: { href: "/foundations", label: "All IB modules" },
    groups: [
      {
        heading: "IB Physics",
        links: [
          { href: "/foundations/physics", label: "All physics pages" },
          ...parts("/foundations/physics", PHYSICS_THEMES),
        ],
      },
      {
        heading: "IB Economics",
        links: [
          { href: "/foundations/economy", label: "All economics pages" },
          ...parts("/foundations/economy", ECONOMICS_THEMES),
        ],
      },
      {
        heading: "IB Maths: data",
        links: [
          { href: "/foundations/quant", label: "All maths pages" },
          ...MATHS.map((m) => ({ href: m.href, label: m.name, question: m.question })),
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
      pathname === m.index.href ||
      m.groups.some((g) =>
        g.links.some((l) => pathname === l.href || pathname.startsWith(l.href + "/")),
      )
    )
      return m.label;
  }
  return null;
}

/** A footer row, so the pages about SimForge itself stay out of the lab menus. */
export const SITE_LINKS: NavLink[] = [
  { href: "/guide", label: "How to use SimForge" },
  { href: "/faq", label: "Questions" },
  { href: "/about", label: "About" },
];

/** Every page in a menu, in order. */
export const pagesOf = (m: NavMenu): NavLink[] => m.groups.flatMap((g) => g.links);

/** The questions the home page offers first: the ones that need the least background. */
export const FEATURED: readonly string[] = [
  "/physics/projectile",
  "/physics/oscillator",
  "/physics/collisions",
  "/physics/gas",
  "/physics/orbits",
  "/economy/solow",
  "/economy/multiplier",
  "/economy/ad-as",
  "/economy/nk3",
  "/economy/nk3/monte-carlo",
  "/quant/datasets",
  "/quant/correlation",
  "/quant/regression",
  "/quant/forecast",
  "/quant/overfitting",
];
