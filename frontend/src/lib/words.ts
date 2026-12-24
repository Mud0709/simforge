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
    "x, π̃, r̃ and ũ",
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
    "The average miss, divided by the usual miss of just repeating the last value (or last season's). Below 1 beats that.",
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
} as const satisfies Record<string, readonly [string, string]>;

export type Word = keyof typeof WORDS;
