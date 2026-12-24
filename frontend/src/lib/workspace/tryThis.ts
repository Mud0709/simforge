/**
 * A few questions for each page: one thing to change, and something to decide before running it.
 * They ask; the simulation answers, so nothing here states a result.
 */
export const TRY_THIS = {
  projectile: [
    "Which angle sends the ball furthest? Decide first, then test it.",
    "Set the drag to 0. Can you find two different angles that land in the same place?",
    "With no drag, does a heavier ball land sooner? Test it, then turn the drag back on.",
    "Watch the horizontal arrow with no drag, then with drag. What changes, and why?",
    "Throw the same ball on Earth and on the Moon with no drag. How many times further does it go?",
    "Add a wind. Does it change how long the ball is in the air? Then set the drag to 0: does the wind still matter?",
  ],
  quadraticDrag: [
    "The dashed path has no air. How much of the range does air take at 20 m/s? And at 40 m/s?",
    "Is 45° still the best angle with air resistance? Run the angle sweep to find out.",
    "Double the mass and leave the drag constant alone. Does the ball get closer to the dashed path?",
    "Raise the drag constant. Does the path stay symmetrical?",
    "Can a strong enough headwind bring the ball back past the cannon? Try a steep throw.",
  ],
  bestAngle: [
    "Throw at every angle with drag on. Is 45° still the best? Guess first.",
    "Set the drag to 0 and the launch height to 10 m. Does the best angle go up or down?",
    "Double the launch speed. Does the best angle change with no drag? And with drag?",
  ],
  bestAngleAir: [
    "Is 45° still the best angle in real air? Guess first, then sweep.",
    "Throw at 40 m/s instead of 20. Should you aim higher or lower?",
    "Launch slowly, at 1 m/s, from 100 m up. Is the best angle higher or lower than with no air?",
  ],
  oscillator: [
    "Raise the damping until the mass stops crossing the middle. What value did it take?",
    "Set the damping to 0. Does the swing ever die out?",
    "Make the mass four times bigger. What happens to the time for one swing?",
    "Pull the mass twice as far before letting go. Does it take longer to swing back?",
    "Drive it at its own natural frequency, then a little away from it. Which moves more?",
  ],
  resonance: [
    "Raise the damping to 8 kg/s. Is there still one best rate to push at?",
    "Make the mass four times bigger. Should you push faster or slower now?",
    "Double the push. Does the best rate change, or only the size of the swings?",
  ],
  collisions: [
    "Lower the restitution to 0. Which is kept: momentum, kinetic energy, both or neither?",
    "Put a left wall at −5 m. Is the blocks' momentum still the same at the end?",
    "Two equal blocks, one at rest, perfectly bouncy (e = 1). What does each do after they meet?",
    "Make the moving block much heavier than the one at rest. How fast does the light one leave?",
  ],
  discs: [
    "Lower the restitution between discs to 0.5. Is momentum still kept? Is kinetic energy?",
    "Set the duration to 2.5 s, so no disc reaches a wall. Is the total momentum still the same?",
    "Aim one disc at the middle of the other. Predict where each one goes, then run it.",
    "Move one disc by a millimetre and run again. How long until the two runs look different?",
  ],
  orbits: [
    "Lower the starting speed (relative velocity, y) to 20 km/s. What shape is the orbit now?",
    "Raise the starting speed a little. Does the planet take more or less time to go round?",
    "Where in the orbit is the planet fastest? Check with the energy graph.",
    "Make body 2 as heavy as body 1. What does the first body do now?",
  ],
  orbitIntegrators: [
    "Set the orbits to 100. Which methods' energy errors stop growing?",
    "Use 1000 and 2000 steps per orbit. Which method improves the most?",
  ],
  pendulum: [
    "Release it from 10°, then from 20°. Does doubling a small swing change the time?",
    "At what angle does one swing take twice as long as the small-swing formula says?",
    "Make the bob ten times heavier. What changes, and what doesn't?",
    "Release it from 179°. Where does the bob spend most of its time?",
  ],
  piCollisions: [
    "Ask for one more digit. How many times heavier does the big block get?",
    "Double the speed of the big block. Does the number of collisions change? Guess first.",
    "Watch the count while the small block is squeezed against the wall. When is it fastest?",
  ],
  charged: [
    "Double the speed. What happens to the circle, and to the time it takes?",
    "Make the charge negative. What changes on the picture?",
    "How could you make the circle half as big without touching the particle?",
    "Does the magnetic force ever speed the particle up? Watch the length of the green arrow.",
  ],
  figureEight: [
    "Start star 1 just 1% too far out and follow 15 loops. What happens to the eight?",
    "Now start it 5% too far out. How many loops does the eight last?",
    "Make star 1 a little heavier than the others. How big a difference can the eight take?",
    "Make the eight four times as big. How many times longer does one loop take?",
  ],
  dragComparison: [
    "Set the drag at launch to 0.05. Can you still tell the three balls apart?",
    "Throw it at 5 m/s from 100 m up, with drag at launch 0.05. Which kind of drag stops it soonest now?",
    "Which kind of drag needs the lower launch angle to go furthest?",
  ],
  gas: [
    "Run the “Dense fluid” preset. How far is its pressure from an ideal gas?",
    "Double the temperature. What happens to the typical speed: does it double too?",
    "Mix heavy and light discs. Which kind moves faster on average?",
  ],
  integrators: [
    "Halve the step. By what factor does each method's error fall?",
    "Lower the drag to 0.1. Which method's error becomes too small to measure?",
  ],
  oscillatorIntegrators: [
    "Which method keeps adding energy? Look at the energy drift graph.",
    "Raise the energy time step to 0.5 s. Which methods still keep the energy under control?",
  ],
  solow: [
    "Set the new savings rate to 0.5 and run again. Do people end up better off?",
    "Now lower it to 0.1. What do people gain first, and what do they lose later?",
    "Look at Output per worker. Does saving more make growth faster forever, or only for a while?",
  ],
  multiplier: [
    "Change the shock to a lump-sum tax of −10. Does a tax cut raise output as much as spending does?",
    "Raise the MPC from 0.8 to 0.9. How much bigger does the multiplier get?",
    "Set the persistence to 0. What is left of the extra spending by the end?",
  ],
  adAs: [
    "Change the shock to cost-push with persistence 0.5. Can prices rise while output falls?",
    "Set the persistence to 0. Where does output go after the shock ends?",
    "Raise κ to 2. Does output get back to normal sooner or later?",
  ],
  nk3: [
    "Slide the bank all the way to tough. Does the economy settle sooner?",
    "Make firms' costs jump. Can the bank fix inflation without hurting output?",
    "Pick “People spend more”, open all settings and set the persistence to 1, so the shock never fades. Does inflation still get back to target?",
  ],
  impulse: [
    "Pick a one-off cost-push shock. Which takes longer to fade, output or inflation?",
    "Lower φ_π to 0.1, so the bank barely reacts to inflation. How long does inflation last now?",
    "Pick a permanent demand shock. What goes back to normal, and what doesn't?",
  ],
  schools: [
    "Pick a one-off monetary shock. Which school has output falling the furthest?",
    "Pick a permanent demand shock. Which school ends up with the most inflation?",
    "Pick a one-off cost-push shock. What do all three agree on?",
  ],
  sensitivity: [
    "Change the outcome to the sacrifice ratio. How many of the settings matter now?",
    "Pick a persistent demand shock and set its persistence to 0.95. Does any setting still matter?",
    "Raise δ to 0.5. Is the order the same?",
  ],
  monteCarlo: [
    "Double the standard deviation. What happens to the band?",
    "Press New seed and run again. What changes, and what stays the same?",
    "Raise the persistence, so each shock lasts longer. Is the future easier or harder to predict?",
  ],
  decay: [
    "Start with 20 nuclei instead of 1000. Is the half-life still steady?",
    "Change the seed and run again. What stays the same and what changes?",
    "How much is left after three half-lives? Work it out first.",
  ],
  uncertainty: [
    "Which matters more here, the uncertainty in a or in b? Halve each in turn.",
    "Subtract instead of multiplying. Do the uncertainties subtract too?",
    "Square a measurement. What happens to its percentage uncertainty?",
  ],
  graphing: [
    "Move one point far from the line. Can a straight line still pass through every bar?",
    "Make every error bar twice as long. How much less sure are you of the gradient?",
    "Make one error bar much longer. Does the gradient’s uncertainty change?",
  ],
  market: [
    "Shift supply by 300 as well as demand. Does the price move?",
    "Set the demand shift to 0 and shift supply right. Do price and quantity move the same way?",
    "Make demand steeper by lowering b. Does the same shift move the price more or less?",
  ],
  inequality: [
    "Load Norway, then South Africa. How much further does the curve bend?",
    "Set the share of revenue returned to 0. Does the tax still close the gap?",
    "Raise the tax to 0.4. How much of the gap is left?",
    "Give every group the same income. What is the Gini coefficient?",
    "Switch to tax bands. Does the richest group really pay the higher rate on everything?",
  ],
  descriptive: [
    "Change 41 to 400. Which moves more, the mean or the median?",
    "Add 10 to every value. What happens to the standard deviation?",
    "Multiply every value by −1. Which statistics change sign?",
    "Make the class width 10. How far is the mean from the table from the real mean?",
  ],
  datasets: [
    "Profile the survey. Which columns can't be averaged, and why?",
    "Set income_gbp to numeric and profile again. How many cells don't fit?",
    "Take NA out of the missing-value markers. Why does the number of missing cells change?",
  ],
  clean: [
    "Drop the rows with a missing value in any column. How much of the survey is left?",
    "Drop the duplicate rows first, then the rows with missing values. Does the order matter?",
    "Fill the missing ages with 0. What happens to the mean age?",
  ],
  explore: [
    "Load the random-walk prices. Does one day's price tell you anything about the next?",
    "Load the prices with momentum and name the date column. Where are the gaps?",
    "Load the line with unequal spread. Where are the points furthest from a line?",
  ],
  correlation: [
    "Load the lab measurements. Which two columns will move together most? Guess first.",
    "Raise the confidence level to 99%. Does the interval get wider or narrower?",
    "Load the line with unequal spread. Does r notice that the scatter grows?",
  ],
  correlationCoverage: [
    "Switch the data to heavy tails. Does the interval still keep its 95% promise?",
    "Use only 4 pairs per sample. Which interval gets worse, Pearson or Spearman?",
    "Set the confidence level to 99%. Does the interval keep that promise too?",
  ],
  regression: [
    "Load the line with unequal spread and fit y on x. Which error bars should you use?",
    "Swap x and y. Does the line explain more, less or the same?",
    "Load the lab measurements and explain period_s with length_cm. Is a straight line the right shape?",
  ],
  regressionCoverage: [
    "Make the error spread equal everywhere. Can you trust the usual error bars now?",
    "Raise the rows per sample to 500. Do the robust error bars get to 95%?",
    "Use only 6 rows per sample. Which error bars do worst?",
  ],
  series: [
    "Analyse the random-walk prices, then set Transform to difference. Does the answer change?",
    "Load the AR(1) series. How does its graph differ from the random walk's?",
    "Load the CO₂ measured at Mauna Loa and set the seasonal period to 12. How big is the yearly swing?",
  ],
  forecast: [
    "CO₂ in the air, 10 months ahead: which methods know that it falls every summer?",
    "Load the random-walk prices. Can any method beat repeating the last value by much?",
    "Load the monthly series with a period of 12. How much does knowing the season help?",
    "Change the horizon from 1 to 20. Which method's error grows fastest?",
  ],
  forecastCoverage: [
    "Switch to the AR(1) series with 20 past values and 10 steps ahead. Does the interval keep its promise?",
    "Raise the history length to 1,000. Does the interval get closer to its promise?",
    "Set the level to 80%. Does it keep that promise any better?",
  ],
  backtest: [
    "Run momentum on the random-walk prices, then on the prices with momentum. Where does it win?",
    "Load the real oil prices. Does following the trend beat simply holding, and would you trust it?",
    "Set the cost to 0, then to 50 basis points. How much of the result was the cost?",
    "Set the lookback to 1. What happens to the number of trades?",
  ],
  outOfSample: [
    "Run it on the random-walk prices. Does the Sharpe ratio hold up on prices the rule never saw?",
    "Change walk-forward to holdout. Does the answer change?",
    "Try only one lookback. Is there less of a drop from the old prices to the new ones?",
  ],
  sharpeCoverage: [
    "Switch the returns to autocorrelated. Can you still trust the interval?",
    "Raise the returns per series from 250 to 2,000. How much surer are you?",
    "Tick the stationary bootstrap with autocorrelated returns. Which interval does best?",
  ],
  overfitting: [
    "Run it on the random-walk prices. How often do shuffled prices do just as well?",
    "Now load the prices with momentum. What changes?",
    "Try only one lookback, then twenty. Which best result would you trust more?",
  ],
} as const satisfies Record<string, readonly string[]>;

/** The same, for a page with several cases: a question must be one the chosen case can answer. */
export const TRY_THIS_BY_CASE = {
  intervention: {
    tax: [
      "Double the tax. Does the welfare lost double too?",
      "Who pays more of the tax, buyers or sellers? Change a slope and look again.",
      "Make buyers pay the tax instead of sellers. Who ends up paying more now?",
    ],
    percentage_tax: [
      "Raise demand to 1500. The rate is the same, so is the tax per unit?",
      "Find a tax per unit that gives the same result as this one.",
      "Raise the rate from 40% to 80%. Does the government get twice as much?",
    ],
    subsidy: [
      "Double the subsidy. Does the government pay twice as much?",
      "Who gains more from the subsidy, buyers or sellers? Change a slope and look again.",
    ],
    price_ceiling: [
      "Set the maximum price to $5. Do all the buyers gain?",
      "Set the maximum price above the free-market price. What does it do?",
    ],
    price_floor: [
      "Raise the minimum price by $2. How much more does the government pay?",
      "Set the minimum price below the free-market price. What does it do?",
    ],
    minimum_wage: [
      "Raise the minimum wage by $2. How many more people can't find a job?",
      "Set a wage of $12, then make demand less sensitive to it (b = 20). Do fewer people lose out?",
      "Set the minimum wage below the free-market wage. What does it do?",
    ],
  },
  kinematics: {
    line: [
      "Change the acceleration from −2 to 2. Does the object still turn back?",
      "Make the time shown 4 s. Where is the object at the end, and how far has it travelled?",
      "Set the acceleration to 0. What do the three graphs look like now?",
    ],
    projectile: [
      "Launch at 30° and at 60°. Which goes further, and which stays up longer?",
      "Double the launch speed. Does the range double?",
      "Launch from 10 m up. Is 45° still the best angle?",
    ],
  },
  shm: {
    spring: [
      "Double the amplitude. What happens to the period?",
      "Make the mass four times bigger. What happens to the period?",
      "Make the spring four times stiffer. What happens to the period?",
    ],
    pendulum: [
      "Would you change its mass or its length to double the period? Test it.",
      "Swing it at 60°. How far out is the small-angle formula?",
      "Take it to the Moon, where g is 1.62. Does it swing faster or slower?",
    ],
  },
  gravity: {
    circular_orbit: [
      "Put the satellite twice as far from the centre. Is gravity half as strong there?",
      "What orbit radius makes the satellite go round once a day?",
      "Make the satellite ten times heavier. Does its period change?",
    ],
    field_on_line: [
      "Where do the two pulls cancel? Guess first, then run it.",
      "Give both bodies the same mass. Where is the null point now?",
      "Double the distance between them. Does the null point move twice as far away?",
    ],
  },
  collisions: {
    collision_1d: [
      "Set e to 0 so the carts stick together. How much kinetic energy goes missing?",
      "Give both carts the same mass and set e to 1. What happens to their velocities?",
      "Double the contact time. What happens to the average force?",
    ],
    explosion_1d: [
      "Make one fragment three times heavier. Which one gets more of the energy?",
      "Give them a speed before the explosion. Is the total momentum still the same after?",
      "Double the contact time. What happens to the average force?",
    ],
    collision_2d: [
      "Make body 1 leave more slowly. Does the collision lose more energy or less?",
      "Change the y-component of v₁. What must body 2 do to keep the momentum the same?",
      "Double the contact time. What happens to the average force?",
    ],
  },
} as const satisfies Record<string, Record<string, readonly string[]>>;
