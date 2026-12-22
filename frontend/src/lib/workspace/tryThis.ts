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
  ],
  quadraticDrag: [
    "The dashed path has no air. How much of the range does the air take away at 20 m/s? At 40 m/s?",
    "Is 45° still the best angle with air resistance? Run the angle sweep to find out.",
    "Double the mass and leave the drag constant alone. Does the ball get closer to the dashed path?",
    "Raise the drag constant. Does the path stay symmetrical?",
  ],
  oscillator: [
    "Make the mass four times bigger. What happens to the time for one swing?",
    "Pull the mass twice as far before letting go. Does it take longer to swing back?",
    "Raise the damping until the mass stops crossing the middle. What value did it take?",
    "Drive it at its own natural frequency, then a little away from it. Which moves more?",
  ],
  collisions: [
    "Two equal blocks, one at rest, perfectly bouncy (e = 1). What does each do after they meet?",
    "Lower the restitution to 0. Which is kept: momentum, kinetic energy, both or neither?",
    "Make the moving block much heavier than the one at rest. How fast does the light one leave?",
  ],
  discs: [
    "Aim one disc slightly off centre. Predict the directions they leave in, then run it.",
    "Set both restitutions to 1. Which stays the same after a wall hit: momentum or kinetic energy?",
    "Move one disc by a millimetre and run again. How long until the two runs look different?",
  ],
  orbits: [
    "Raise the starting speed a little. Does the planet take more or less time to go round?",
    "Where in the orbit is the planet fastest? Check with the energy graph.",
    "Make body 2 as heavy as body 1. What does the first body do now?",
  ],
  orbitIntegrators: [
    "Which method keeps the energy error from growing? Decide from the graph after 100 orbits.",
    "Halve the step. Which method improves the most?",
  ],
  gas: [
    "Double the temperature. What happens to the typical speed: does it double too?",
    "Mix heavy and light discs. Which kind moves faster on average?",
    "Make the box bigger with the same discs. Does Z get closer to 1?",
  ],
  integrators: [
    "Halve the step. By what factor does each method's error fall?",
    "Which method would you pick if every step cost the same to compute?",
  ],
  oscillatorIntegrators: [
    "Which method slowly invents energy? Look at the energy drift graph.",
    "Halve the step. By what factor does each method's error fall?",
  ],
  solow: [
    "Set the new savings rate to 0.5 and run again. Do people end up better off?",
    "Now lower it to 0.1. What do people gain first, and what do they lose later?",
    "Look at Output per worker. Does saving more make growth faster forever, or only for a while?",
  ],
  multiplier: [
    "Raise the MPC from 0.8 to 0.9. How much bigger does the multiplier get?",
    "Compare a spending rise with a tax cut of the same size. Which raises output more?",
    "Raise the tax rate. Why does each round of spending get smaller?",
  ],
  adAs: [
    "Give demand a permanent boost. What happens to output at first, and in the long run?",
    "Try a cost-push shock. Can prices rise while output falls?",
    "Make the SRAS curve steeper. Does output return to potential faster or slower?",
  ],
  nk3: [
    "Make the central bank react more strongly to inflation. What happens to the output gap?",
    "Try a cost-push shock. Can the bank fix inflation and output at the same time?",
    "Make the response to inflation very strong. At what point does the page refuse, and why?",
  ],
  monteCarlo: [
    "Double the standard deviation. What happens to the band?",
    "Press New seed and run again. What changes, and what stays the same?",
    "Raise the persistence, so each shock lasts longer. Is the future easier or harder to predict?",
  ],
  kinematics: [
    "Launch at 30° and at 60°. Which goes further, and which stays up longer?",
    "Double the launch speed. Does the range double?",
    "Give the object a negative acceleration. When does it turn back? Read it off the v graph.",
  ],
  shm: [
    "Double the amplitude. What happens to the period?",
    "Where is the mass moving fastest, and where is its acceleration largest?",
    "Which would you change to make the pendulum tick twice as slowly: its mass or its length?",
  ],
  gravity: [
    "Move the satellite twice as far from the centre. Does its speed halve?",
    "At what height does the satellite go round once a day?",
    "Between the Earth and the Moon, where do the two pulls cancel? Guess, then check.",
  ],
  foundationsCollisions: [
    "Make the collision perfectly inelastic. Where did the missing kinetic energy go?",
    "Give both carts the same mass and e = 1. What happens to their velocities?",
    "Double the contact time. What happens to the average force?",
  ],
  decay: [
    "Start with 20 nuclei instead of 1000. Does the graph still look like a smooth curve?",
    "Run it twice with different seeds. What stays the same and what changes?",
    "How much is left after three half-lives? Work it out first.",
  ],
  uncertainty: [
    "Square a measurement. What happens to its percentage uncertainty?",
    "Which matters more here, the uncertainty in a or in b? Halve each in turn.",
  ],
  graphing: [
    "Make one error bar much bigger. How does the gradient's uncertainty change?",
    "Move one point far from the line. How much does the best fit follow it?",
  ],
  market: [
    "Shift demand right. Do price and quantity move the same way?",
    "Shift supply right instead. What happens to total revenue?",
    "Make demand steeper. Does the same shift move the price more or less?",
  ],
  intervention: [
    "Who pays more of the tax, buyers or sellers? Change a slope and look again.",
    "Set the ceiling above the free-market price. What does it do?",
    "Double the tax. Does the welfare lost double too?",
  ],
  inequality: [
    "Give every group the same income. What is the Gini coefficient?",
    "Raise the tax with everything paid back as an equal transfer. How far does the Gini fall?",
  ],
  descriptive: [
    "Add one very large value. Which moves more, the mean or the median?",
    "Add 10 to every value. What happens to the standard deviation?",
  ],
} as const satisfies Record<string, readonly string[]>;
