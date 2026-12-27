/** One plain line for each word a page shows without explaining it, listed under the page. */
export const WORDS = {
  logPoints: [
    "Log points",
    "A way to measure a gap from normal. For small gaps, 1 log point is about 1%.",
  ],
  adSlope: [
    "AD slope η",
    "How much spending rises when the money people hold buys 1% more. At 1, the two rise together.",
  ],
  srasSlope: [
    "SRAS slope κ",
    "How much prices rise for each 1% that output is above normal. A bigger κ makes SRAS steeper.",
  ],
  phillips: [
    "Phillips slope κ",
    "How much inflation rises for each 1% that output is above normal.",
  ],
  okun: [
    "Okun coefficient β",
    "How many percent of output go with 1 point of unemployment. At 2, output 2% below normal means unemployment 1 point above normal.",
  ],
  rule: [
    "φ_π and φ_x",
    "How strongly the central bank moves the real interest rate when inflation (φ_π) or output (φ_x) is off target.",
  ],
  rateSensitivity: [
    "Rate sensitivity a",
    "How much output falls, in percent, one period after the real interest rate goes up by 1 point.",
  ],
  nkGaps: [
    "Gaps x · π̃ · r̃ · ũ",
    "How far output, inflation, the real interest rate and unemployment are from normal. All four are 0 when nothing has happened.",
  ],
  persistence: [
    "Persistence ρ",
    "The share of a shock still there one period later. At 0 it lasts one period, at 1 it never fades.",
  ],
  triangle: [
    "Stability triangle",
    "The settings that let the economy settle. Outside it the bank reacts so hard that each swing is bigger than the last.",
  ],
  spectralRadius: [
    "Spectral radius",
    "How fast shocks die out: about the share of a gap that is left after each period. At 1 or more they never do.",
  ],
  sacrificeRatio: [
    "Sacrifice ratio",
    "How much output is given up, added over time, for each point that inflation comes down.",
  ],
  z: [
    "Compressibility factor Z",
    "The pressure divided by what an ideal gas would have in the same box. Ideal is 1. Discs take up room, so they hit the walls more often and Z goes above 1.",
  ],
  pi: [
    "Why the bounces count out π",
    "Put a light block between a wall and a block 100 times heavier and they collide 31 times; make it 10,000 times heavier and it is 314. If you plot the two speeds, each scaled by the square root of its mass, constant energy keeps the point on a circle, and every two bounces, block then wall, turn it by the same small angle. The count is twice the number of those turns that fit into half a turn, and half a turn is π.",
  ],
  rk4: [
    "RK4",
    "Looks at the slope four times in every step and averages them, so its errors are tiny over a short run.",
  ],
  symplectic: [
    "Symplectic",
    "A method whose energy error stays small however long it runs, instead of building up.",
  ],
  order: [
    "Order",
    "How fast the error shrinks with the step. Halve the step and order 1 halves the error, order 2 divides it by 4 and order 4 by 16.",
  ],
  sharpe: [
    "Sharpe ratio",
    "Average return divided by how much the returns jump about, scaled to a year. Higher means a smoother ride for the same gain.",
  ],
  drawdown: ["Drawdown", "How far the money has fallen from its highest point so far."],
  longShort: [
    "Long and short",
    "Long gains when the price goes up. Short is a bet that it goes down, and loses when it goes up.",
  ],
  basisPoint: ["Basis point (bps)", "A hundredth of a percent, so 10 bps is 0.1%."],
  outOfSample: [
    "Out of sample",
    "Tested on prices that played no part in choosing the rule. In-sample prices are the ones used to choose it.",
  ],
  walkForward: [
    "Walk-forward",
    "Choose on one stretch of prices, test on the next, then move both along and repeat.",
  ],
  bootstrap: [
    "Bootstrap",
    "Rebuilds the past many times from random pieces of itself, to see how much an answer depends on luck.",
  ],
  coverage: [
    "Coverage",
    "How often an interval really holds the true value. A 95% interval should do so 95 times in 100.",
  ],
  psr: [
    "Probabilistic Sharpe ratio (PSR)",
    "How sure the data lets you be that the rule's true Sharpe ratio is above zero. 50% is a coin toss.",
  ],
  dsr: [
    "Deflated Sharpe ratio (DSR)",
    "The same, but above the best score that luck alone would reach after trying this many settings.",
  ],
  r2: [
    "R²",
    "The share of the ups and downs in y that the line explains. 100% means every point is on it.",
  ],
  hc3: [
    "HC3",
    "Error bars for a slope that stay fair when the points spread out more in some places than in others.",
  ],
  durbinWatson: [
    "Durbin-Watson",
    "Checks if each miss looks like the one before it. Near 2 means no link, near 0 means alike and near 4 means they take turns.",
  ],
  correlation: [
    "Correlation r",
    "How close two columns are to a straight line: 1 going up, −1 going down, 0 for no straight-line link.",
  ],
  autocorrelation: [
    "Autocorrelation",
    "How much each value looks like an earlier one. Near 1 they are alike and near 0 there is no straight-line link.",
  ],
  unitRoot: [
    "Unit root",
    "A series with one has no level to come back to, like a random walk. The ADF test looks for evidence against it.",
  ],
  kpss: [
    "KPSS",
    "The opposite test to ADF: it looks for evidence that the series has no steady level.",
  ],
  stl: ["STL", "Splits a series into a slow trend, a repeating season and whatever is left."],
  mase: [
    "MASE",
    "The average miss, divided by the usual miss of just repeating the last value (or last season's) one step ahead. Lower is better: compare it with the other methods' scores.",
  ],
  aic: [
    "AIC",
    "A score for choosing between models. It rewards a close fit and charges for every extra number used. The lowest wins.",
  ],
  ljungBox: [
    "Ljung-Box",
    "Checks if what the model missed still has a pattern over time. A small p-value says it does.",
  ],
  ar: ["AR(p)", "Predicts the next value from the last p values, each with its own weight."],
  restitution: [
    "Restitution e",
    "How bouncy a hit is: the speed two things separate at, divided by the speed they met at. At 1 they part as fast as they met, at 0 they don't bounce.",
  ],
  eventCap: ["Event cap", "The most collisions the run will work out before it stops."],
  dragB: [
    "Drag coefficient b",
    "How hard the air pushes back: b times the speed, against the motion. Twice as fast means twice the push.",
  ],
  omega0: [
    "Natural frequency ω₀",
    "How fast the mass would swing if left alone, in radians per second. One full swing is 2π radians.",
  ],
  zeta: [
    "Damping ratio ζ",
    "How strong the damping is. Below 1 the mass swings and dies out (underdamped), at 1 it comes back as fast as it can without swinging past (critically damped), above 1 it creeps back (overdamped).",
  ],
  drive: [
    "Drive",
    "A push that goes back and forth. Its amplitude is how hard it pushes and its angular frequency is how often.",
  ],
  phaseLag: [
    "Phase lag δ",
    "How far the mass is behind the push. At 0 they move together, at π they move opposite ways.",
  ],
  tolerance: [
    "Tolerance",
    "How much error the solver allows itself in each step. Smaller is more careful and takes longer.",
  ],
  eccentricity: [
    "Eccentricity",
    "How stretched the orbit is. 0 is a circle, close to 1 is a long thin oval.",
  ],
  au: [
    "AU",
    "Astronomical unit, the average distance from the Earth to the Sun: about 150 million km.",
  ],
  atomicMass: ["u", "Atomic mass unit, about the mass of one proton: 1.66 × 10⁻²⁷ kg."],
  mpc: [
    "MPC c",
    "Marginal propensity to consume: how much of each extra unit of income, after tax, people spend.",
  ],
  importShare: [
    "Import propensity m",
    "How much of each extra unit of income goes on goods from abroad.",
  ],
  spentAgain: [
    "b",
    "The share of each extra unit of income that is spent again at home: what people spend after tax, minus imports. The multiplier is 1 ÷ (1 − b).",
  ],
  effectiveWorker: [
    "Per effective worker",
    "Divided by the number of workers and by how productive technology makes each one, so growth from those two is taken out.",
  ],
  capitalShare: [
    "Capital share α",
    "How much of what the economy earns goes to capital. A bigger α means extra capital keeps helping for longer.",
  ],
  kStar: [
    "k*",
    "The capital per effective worker where the economy settles, because saving just replaces what wears out and equips new workers.",
  ],
  goldenRule: [
    "Golden rule",
    "The savings rate that gives the most consumption in the long run. Save more than that and people end up with less to spend.",
  ],
  halfLife: ["Half-life", "How long it takes for half of the gap to close."],
  pacf: [
    "Partial autocorrelation (PACF)",
    "The link between a value and an earlier one, after taking out what the values in between explain.",
  ],
  lag: ["Lag", "How many steps back in time. Lag 1 is the value just before."],
  tornado: [
    "Tornado graph",
    "One bar per setting, longest at the top. The longer the bar, the more the outcome moves when that setting does.",
  ],
  pValue: [
    "p-value",
    "How often luck alone would give a result at least this strong if there were nothing there. Small means luck is a poor explanation.",
  ],
  qq: [
    "Q-Q plot",
    "The misses in order of size, against what a bell curve would give. If they follow a bell curve, the points lie on the line.",
  ],
} as const satisfies Record<string, readonly [string, string]>;

export type Word = keyof typeof WORDS;
