import type { ModuleCard } from "@/components/ModuleCards";

/** The IB modules built so far, by subject and syllabus topic (docs/IB_FOUNDATIONS.md). */
export const PHYSICS: readonly ModuleCard[] = [
  {
    name: "Kinematics and motion graphs",
    syllabus: "A.1 (SL and HL; drag qualitative)",
    href: "/foundations/physics/kinematics",
    question: "What do the motion graphs tell you?",
    description:
      "Constant acceleration on a line, with its s-t, v-t and a-t graphs. Then a projectile, " +
      "with and without air resistance.",
  },
  {
    name: "Momentum, impulse and collisions",
    syllabus: "A.2 (1-D SL, 2-D HL), energy from A.3",
    href: "/foundations/physics/collisions",
    question: "Where does the energy go in a collision?",
    description:
      "Two bodies collide or push apart. See what happens to momentum and kinetic energy, and " +
      "read the impulse off a force-time graph.",
  },
  {
    name: "Forces on a slope",
    syllabus: "A.2 (SL and HL)",
    href: "/foundations/physics/slope",
    question: "Will the block slide?",
    description:
      "Tilt a slope and see every force on the block. Find the angle where friction gives way, " +
      "and the push that starts it moving up.",
  },
  {
    name: "Rotation",
    syllabus: "A.4 (HL)",
    href: "/foundations/physics/rotation",
    question: "What rolls down a slope the fastest?",
    description:
      "Race balls, cylinders and hoops down a slope. Then turn a wheel with a force and let clay fall on its rim.",
  },
  {
    name: "Springs",
    syllabus: "A.2, A.3 (SL and HL)",
    href: "/foundations/physics/springs",
    question: "How much energy does a spring store?",
    description:
      "Hang a load on a spring or let it push a trolley away. Read the stored energy as the area under its force graph.",
  },
  {
    name: "Falling through a fluid",
    syllabus: "A.2 (SL and HL)",
    href: "/foundations/physics/fluid",
    question: "How fast does a ball fall through a fluid?",
    description:
      "Drop a ball in water, glycerol or honey. Watch the drag grow until the weight, the buoyancy and the drag balance.",
  },
  {
    name: "Work, energy and power",
    syllabus: "A.3 (SL and HL)",
    href: "/foundations/physics/energy",
    question: "Where does the energy go?",
    description:
      "Follow a ride down a track as height turns into speed and heat. Or lift a load with a " +
      "motor and find its efficiency.",
  },
  {
    name: "Gravitational fields and circular orbits",
    syllabus: "D.1 (SL; orbital speed, potential, energy and escape speed HL)",
    href: "/foundations/physics/gravity",
    question: "How does gravity change with distance?",
    description:
      "Put a satellite in orbit and get its field strength, speed, period and energy. Or find " +
      "where the fields of two bodies cancel.",
  },
  {
    name: "Electric field of two charges",
    syllabus: "D.2 (potential and energy HL)",
    href: "/foundations/physics/charges",
    question: "Where is the field of two charges zero?",
    description:
      "Place two charges and see their field, the force between them and the spot where the field vanishes.",
  },
  {
    name: "Charge between two plates",
    syllabus: "D.3 (SL and HL)",
    href: "/foundations/physics/deflection",
    question: "Will the particle get through?",
    description:
      "Shoot an electron, a proton or an alpha particle between charged plates. Then use a magnetic field to keep it straight.",
  },
  {
    name: "Induction",
    syllabus: "D.4 (HL)",
    href: "/foundations/physics/induction",
    question: "How does motion make a voltage?",
    description:
      "Slide a rod through a magnetic field, turn a coil like a generator, or switch a field off. See the voltage and which way the current flows.",
  },
  {
    name: "Energy levels",
    syllabus: "E.1 (Bohr’s model HL)",
    href: "/foundations/physics/energy-levels",
    question: "Why does a gas glow in only a few colours?",
    description:
      "Let an electron jump between the levels of a hydrogen atom. See the photon it gives off and the line it draws in the spectrum.",
  },
  {
    name: "Gold foil",
    syllabus: "E.1 (closest approach HL)",
    href: "/foundations/physics/gold-foil",
    question: "How did a few bounces reveal the nucleus?",
    description:
      "Shoot an alpha particle at a gold nucleus. See how far it is turned aside, and use its closest approach to limit the size of the nucleus.",
  },
  {
    name: "Quantum physics",
    syllabus: "E.2 (HL)",
    href: "/foundations/physics/quantum",
    question: "Is light a wave or a stream of particles?",
    description:
      "Knock electrons out of a metal with light, bounce X-rays off electrons, and see electrons themselves behave like waves.",
  },
  {
    name: "Simple harmonic motion",
    syllabus: "C.1 (SL; phase angle and energy HL)",
    href: "/foundations/physics/shm",
    question: "What sets the period?",
    description:
      "A mass on a spring or a pendulum: its motion graphs, period and energy. The pendulum's " +
      "small-angle period is shown beside its exact one.",
  },
  {
    name: "Travelling waves",
    syllabus: "C.2 (SL and HL)",
    href: "/foundations/physics/waves",
    question: "What moves when a wave passes?",
    description:
      "Send a wave through a medium and watch one point of it. See why the graph along the wave and the graph over time are not the same.",
  },
  {
    name: "Refraction",
    syllabus: "C.3 (SL and HL)",
    href: "/foundations/physics/refraction",
    question: "Where does light go when it meets glass?",
    description:
      "Send a beam from one material into another and watch its crests turn. Find the angle where nothing gets through any more.",
  },
  {
    name: "Relativity",
    syllabus: "A.5 (HL)",
    href: "/foundations/physics/relativity",
    question: "Why does a fast traveller age less?",
    description:
      "Fly a ship to a star close to the speed of light. Compare the clocks and the distance on board with those on Earth.",
  },
  {
    name: "Two-source interference",
    syllabus: "C.3 (SL; wide slits HL)",
    href: "/foundations/physics/interference",
    question: "Where do two waves cancel?",
    description:
      "Shine light through two slits, or walk past two speakers, and find where the waves add up and where they cancel.",
  },
  {
    name: "Standing waves",
    syllabus: "C.4 (SL and HL)",
    href: "/foundations/physics/standing-waves",
    question: "Which notes can a string or pipe play?",
    description:
      "Watch a harmonic on a string or in a pipe, with its nodes and antinodes, and see which " +
      "notes fit the length.",
  },
  {
    name: "The Doppler effect",
    syllabus: "C.5 (SL; moving source or observer of sound HL)",
    href: "/foundations/physics/doppler",
    question: "How does motion change the wave you receive?",
    description:
      "Move the source of a sound, the listener or a galaxy, and compare the wave sent with the " +
      "wave received.",
  },
  {
    name: "Heating and changing phase",
    syllabus: "B.1 (SL and HL)",
    href: "/foundations/physics/heating",
    question: "Why does the temperature stop rising?",
    description:
      "Heat ice until it is steam. See how long each stage takes, and what the energy does while " +
      "the temperature stays the same.",
  },
  {
    name: "Greenhouse effect",
    syllabus: "B.2 (SL and HL)",
    href: "/foundations/physics/greenhouse",
    question: "What keeps Earth warmer than sunlight alone?",
    description:
      "Follow sunlight in and infrared out. Change the gases or the albedo and see where the temperature of the ground settles.",
  },
  {
    name: "The gas laws",
    syllabus: "B.3 (SL and HL)",
    href: "/foundations/physics/gas-laws",
    question: "What happens when you squeeze or heat a gas?",
    description:
      "Keep the temperature, pressure or volume the same and change the others. See the " +
      "particles before and after.",
  },
  {
    name: "Thermodynamics",
    syllabus: "B.4 (HL)",
    href: "/foundations/physics/thermodynamics",
    question: "How much of the heat can become work?",
    description:
      "Heat, squeeze and expand a gas under a piston. Follow the heat, the work and the entropy, up to the best engine there can be.",
  },
  {
    name: "Resistors in circuits",
    syllabus: "B.5 (SL and HL)",
    href: "/foundations/physics/circuits",
    question: "How do resistors share the current and voltage?",
    description:
      "Connect three resistors in series, in parallel or both, to a cell with its own " +
      "resistance. Follow the current round.",
  },
  {
    name: "Resistance of wires and sensors",
    syllabus: "B.5 (SL and HL)",
    href: "/foundations/physics/resistance",
    question: "What sets a resistance?",
    description:
      "Change the material, length and thickness of a wire. Then use a heat or light sensor in a potential divider.",
  },
  {
    name: "Radioactive decay as a random process",
    syllabus: "E.3 (SL; decay constant and N = N₀e^(−λt) AHL)",
    href: "/foundations/physics/decay",
    question: "How can random decays give a steady half-life?",
    description:
      "Let the same sample decay many times, read the half-life off the graph and compare it with " +
      "the true value.",
  },
  {
    name: "Fission",
    syllabus: "E.4 (SL and HL)",
    href: "/foundations/physics/fission",
    question: "What keeps a reactor from running away?",
    description:
      "Run a chain reaction in uranium-235. Move the control rods, take away the moderator and find the setting that keeps it steady.",
  },
  {
    name: "Fusion and stars",
    syllabus: "E.5 (SL and HL)",
    href: "/foundations/physics/stars",
    question: "How large is a star that looks like a dot?",
    description:
      "Use a star’s light, its colour and its yearly shift to find its size and distance. Place it on the Hertzsprung-Russell diagram.",
  },
  {
    name: "Background count and decay chains",
    syllabus: "E.3 (SL and HL; decay chain is an extension)",
    href: "/foundations/physics/background",
    question: "What else is decaying?",
    description:
      "See how background radiation spoils a half-life, and what happens when the daughter nuclei decay too.",
  },
  {
    name: "Propagating uncertainties",
    syllabus: "Tool 3: processing uncertainties (SL and HL)",
    href: "/foundations/physics/uncertainty",
    question: "How far off could the answer be?",
    description:
      "Combine two measurements by +, −, ×, ÷ or a power. See the IB rule step by step, the true " +
      "worst case and the typical spread.",
  },
  {
    name: "Graphs with error bars",
    syllabus: "Tool 3: graphing, max and min gradient lines (SL and HL)",
    href: "/foundations/physics/graphing",
    question: "How sure can you be of the gradient?",
    description:
      "Plot data with error bars and get the maximum- and minimum-gradient lines, the gradient's " +
      "uncertainty, and a warning when no straight line fits.",
  },
];

export const ECONOMICS: readonly ModuleCard[] = [
  {
    name: "Market equilibrium and elasticity",
    syllabus: "2.1 to 2.3, 2.5 (PED, YED) and 2.6 (PES)",
    href: "/foundations/economy/market",
    question: "What moves the price?",
    description:
      "Shift demand or supply and see what happens to the price and quantity. Also covers " +
      "consumer and producer surplus, shortages and elasticities.",
  },
  {
    name: "Taxes, subsidies and price controls",
    syllabus: "2.7 role of government",
    href: "/foundations/economy/intervention",
    question: "Who gains and who loses?",
    description:
      "Add an indirect tax, a subsidy or a price limit and see who gains, who loses and how " +
      "much welfare is lost.",
  },
  {
    name: "Lorenz curve and Gini coefficient",
    syllabus: "3.4 inequality",
    href: "/foundations/economy/inequality",
    question: "How far can taxes close the gap?",
    description:
      "Set each group's income to get the Lorenz curve and the Gini coefficient. Then add a tax " +
      "and a transfer and see how much they change.",
  },
  {
    name: "Externalities",
    syllabus: "2.8 market failure",
    href: "/foundations/economy/externalities",
    question: "How much is best for everyone?",
    description:
      "A good that harms or helps people outside the market. Try a tax, a subsidy or permits " +
      "and see how much of the lost welfare comes back.",
  },
  {
    name: "Market power",
    syllabus: "2.11 (HL)",
    href: "/foundations/economy/market-power",
    question: "How much does a firm with no rivals charge?",
    description:
      "Run a monopoly, one brand of many or a small firm in a crowd. Find the output with the most profit and the welfare that is lost.",
  },
  {
    name: "The AD-AS diagram",
    syllabus: "3.2 aggregate demand and supply",
    href: "/foundations/economy/ad-as",
    question: "Does more spending bring more output, or just higher prices?",
    description:
      "Change spending, costs or potential output and compare the Keynesian and neoclassical " +
      "supply curves.",
  },
  {
    name: "Monetary policy",
    syllabus: "3.5 (money market HL)",
    href: "/foundations/economy/monetary-policy",
    question: "How do interest rates steer the economy?",
    description:
      "Change the interest rate or the supply of money and follow it through spending to output and prices. Find the rate that closes the gap.",
  },
  {
    name: "Fiscal policy",
    syllabus: "3.6 (multiplier and crowding out HL)",
    href: "/foundations/economy/fiscal-policy",
    question: "Can the government spend its way out of a slump?",
    description:
      "Change government spending or taxes and follow the money from round to round. See what it does to output, prices and the budget.",
  },
  {
    name: "Shared resources",
    syllabus: "2.8 (SL and HL)",
    href: "/foundations/economy/commons",
    question: "Why do shared fish run low?",
    description:
      "Let anyone fish in a shared sea and watch boats and fish year by year. Then try licences or a tax.",
  },
  {
    name: "Phillips curve",
    syllabus: "3.3 (HL)",
    href: "/foundations/economy/phillips",
    question: "Can we trade inflation for jobs?",
    description:
      "Move an economy along its short-run curve, then see where it ends once people expect the new inflation.",
  },
  {
    name: "Exchange rates",
    syllabus: "4.5 (comparing systems HL)",
    href: "/foundations/economy/exchange-rate",
    question: "What makes a currency stronger?",
    description:
      "Shift the demand for pounds or their supply, see the rate move, and see what that does to " +
      "the prices of exports and imports.",
  },
  {
    name: "Trade and protection",
    syllabus: "4.1 and 4.2 (calculations HL)",
    href: "/foundations/economy/trade",
    question: "Who wins from trade, and who loses?",
    description:
      "Open a market to the world price, then protect it with a tariff, a quota or a subsidy " +
      "and count who gains and who pays.",
  },
  {
    name: "Measuring GDP and inflation",
    syllabus: "3.1 and 3.3 (weighted index HL)",
    href: "/foundations/economy/gdp",
    question: "Are people really better off?",
    description:
      "Take rising prices and a growing population out of GDP, and build an inflation rate from " +
      "a weighted price index.",
  },
];

export const MATHS: readonly ModuleCard[] = [
  {
    name: "Describing data the IB way",
    syllabus: "Maths AA 4.2 and 4.3",
    href: "/foundations/quant/descriptive",
    question: "What’s typical, and what stands out?",
    description:
      "Type in your own data and get its averages, quartiles, standard deviation, outliers and " +
      "box plot. Then see what changes when every value becomes ax + b.",
  },
  {
    name: "Correlation and regression",
    syllabus: "Maths AA 4.4 and 4.10",
    href: "/foundations/quant/correlation",
    question: "Can one thing predict the other?",
    description:
      "Type in pairs of numbers and watch a line turn until it fits them best. Then use it to " +
      "predict, and see when you shouldn’t.",
  },
  {
    name: "Conditional probability",
    syllabus: "Maths AA 4.6 and 4.11 (Bayes’ theorem HL 4.13)",
    href: "/foundations/quant/probability",
    question: "How much does a clue change the chance?",
    description:
      "Work out what a positive test really means, check whether two events are independent, and turn P(B|A) round into P(A|B).",
  },
  {
    name: "Expected value",
    syllabus: "Maths AA 4.7 (SL and HL)",
    href: "/foundations/quant/expected-value",
    question: "Is this game worth playing?",
    description:
      "Set the prizes and chances of a wheel, find its fair price, and let the computer play it thousands of times.",
  },
  {
    name: "Sampling",
    syllabus: "Maths AA 4.1 (SL and HL)",
    href: "/foundations/quant/sampling",
    question: "Can a few students speak for a school?",
    description:
      "Ask some of the 1000 students of a made-up school how long they sleep. Compare five ways of choosing them with the truth.",
  },
  {
    name: "Binomial and normal distributions",
    syllabus: "Maths AA 4.8, 4.9 and 4.12",
    href: "/foundations/quant/distributions",
    question: "How many tries until luck evens out?",
    description:
      "Repeat coin flips or measurements up to 100,000 times and compare what comes up with the " +
      "exact chances.",
  },
  {
    name: "Inverse normal",
    syllabus: "Maths AA 4.9 and 4.12",
    href: "/foundations/quant/inverse-normal",
    question: "Which value has this share of the others below it?",
    description:
      "Go backwards from a probability to the value it belongs to. Or find an unknown mean or standard deviation from one or two known probabilities.",
  },
];

/** Pages of the main Physics lab that cover an IB topic with no page of its own here. */
export const PHYSICS_LAB: readonly ModuleCard[] = [
  {
    name: "Oscillators and damping",
    syllabus: "C.4 (SL and HL)",
    href: "/physics/oscillator",
    question: "What makes a swing die out?",
    description:
      "Add friction to an oscillation and see light, critical and heavy damping. Then push it at " +
      "a steady rhythm.",
  },
  {
    name: "Resonance",
    syllabus: "C.4 (SL and HL)",
    href: "/physics/oscillator/resonance",
    question: "How fast should you push to make it swing most?",
    description:
      "Push the same oscillator at many frequencies and get its resonance curve. More friction " +
      "makes the peak lower and wider.",
  },
];

export interface Theme {
  /** What a syllabus reference of this theme starts with: "A" for A.1, "2" for 2.1. */
  part: string;
  name: string;
}
export const PHYSICS_THEMES: readonly Theme[] = [
  { part: "A", name: "Space, time and motion" },
  { part: "B", name: "The particulate nature of matter" },
  { part: "C", name: "Wave behaviour" },
  { part: "D", name: "Fields" },
  { part: "E", name: "Nuclear and quantum physics" },
  { part: "Tool", name: "Data and uncertainty" },
];
export const ECONOMICS_THEMES: readonly Theme[] = [
  { part: "2", name: "Microeconomics" },
  { part: "3", name: "Macroeconomics" },
  { part: "4", name: "The global economy" },
];
/** "Theme A", "Unit 2" or "Tool 3", as the guides call them. */
export const themeLabel = ({ part, name }: Theme) =>
  part === "Tool" ? name : `${/^\d/.test(part) ? "Unit " : ""}${part}. ${name}`;
export const themeId = ({ part }: Theme) => `part-${part.toLowerCase()}`;
/** The modules of one theme, in the guide's order. */
export const modulesOf = (theme: Theme, modules: readonly ModuleCard[]) =>
  modules
    .filter((m) => m.syllabus.startsWith(theme.part))
    .toSorted((a, b) => a.syllabus.slice(0, 3).localeCompare(b.syllabus.slice(0, 3)));
