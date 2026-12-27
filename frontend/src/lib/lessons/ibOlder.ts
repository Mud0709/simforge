/** Lessons of the first IB Foundations pages, each with a form of its own. */
import type {
  DescriptiveResponse,
  FoundationsCollisionsResponse,
  FoundationsDecayResponse,
  FoundationsGraphingResponse,
  FoundationsGravityResponse,
  FoundationsShmResponse,
  FoundationsUncertaintyResponse,
  InequalityResponse,
  InterventionResponse,
  MarketResponse,
} from "@/lib/api/client";
import { money } from "@/lib/foundations/kit/money";
import { num, percent } from "@/lib/workspace/answers/words";
import { say } from "./say";
import type { LessonPlan } from "./types";

const minutes = (seconds: number) => `${num(seconds / 60)} minutes`;
const km = (metres: number) =>
  `${Math.round(metres / 1e6) * 1000} km`.replace(/(\d)(\d{3}) /, "$1,$2 ");

export const SHM_LESSONS: Record<"spring" | "pendulum", LessonPlan<FoundationsShmResponse>> = {
  spring: {
    offer: "Learn what makes something swing back and forth, in 4 short steps.",
    steps: [
      {
        title: "Back and forth",
        settings: {},
        say:
          "{x} is how far the mass is from the middle. The furthest it gets is the amplitude {x₀}. " +
          "One full trip there and back takes the period {T}: 0.993 s here.",
        ask: "Let it swing twice as far: set {x₀} to 0.2 m. Does each trip take longer?",
        change: "x0",
        to: "0.2",
        reply: (r) =>
          `No, still ${say(r.shm.period, "s")}. It goes further, but also faster: up to ` +
          `${say(r.shm.max_speed, "m/s")} instead of 0.632 m/s.`,
      },
      {
        title: "Heavier is slower",
        settings: {},
        say: "Only two things set the period: the mass and the spring. {T} = 2π√({m} ÷ {k}).",
        ask: "Make the mass 4 times as big: set {m} to 2 kg.",
        change: "m",
        to: "2",
        reply: (r) =>
          `The period doubles to ${say(r.shm.period, "s")}, not 4 times, because of the square root.`,
      },
      {
        title: "Always pulled back",
        settings: {},
        say:
          "The spring pulls towards the middle, and harder the further away the mass is. So {a} = " +
          "−ω²{x}: the minus means towards the middle. That is what makes motion simple harmonic.",
        ask: "Use a stiffer spring: set {k} to 80 N/m.",
        change: "k",
        to: "80",
        reply: (r) =>
          "It pulls 4 times as hard, so the biggest acceleration goes from 4 to " +
          `${say(r.shm.max_acceleration, "m/s²")} and the period halves to ${say(r.shm.period, "s")}.`,
      },
      {
        title: "Energy goes back and forth too",
        settings: {},
        say:
          "At the ends the mass stops, and all the energy is stored in the spring. In the middle it " +
          "is all motion. The total stays at ½{k}{x₀}² = 0.1 J.",
        ask: "Set {x₀} to 0.2 m again. How much energy does it have now?",
        change: "x0",
        to: "0.2",
        reply: (r) =>
          `${say(r.shm.total_energy, "J")}. Twice as far takes 4 times the energy, because {x₀} is ` +
          "squared.",
      },
    ],
  },
  pendulum: {
    offer: "Find out what sets the time of a swing, in 4 short steps.",
    steps: [
      {
        title: "A longer string",
        settings: {},
        say: "One full swing there and back takes the period {T}. This 1 m pendulum takes 2.01 s.",
        ask: "Make it 4 times as long: set {l} to 4 m.",
        change: "length",
        to: "4",
        reply: (r) =>
          `The period doubles to ${say(r.shm.period, "s")}. {T} = 2π√({l} ÷ {g}), and √4 = 2.`,
      },
      {
        title: "A heavier weight",
        settings: {},
        say: "The mass isn’t in {T} = 2π√({l} ÷ {g}).",
        ask: "See if that is true: set {m} to 1 kg, 5 times as much.",
        change: "m",
        to: "1",
        reply: (r) =>
          `Still ${say(r.shm.period, "s")}. Gravity pulls 5 times as hard, but there is 5 times as ` +
          "much to move.",
      },
      {
        title: "On the Moon",
        settings: {},
        say: "{g} is how strongly gravity pulls on each kilogram: 9.81 N on Earth.",
        ask: "Take the pendulum to the Moon: set {g} to 1.62 N/kg.",
        change: "g",
        to: "1.62",
        reply: (r) => `Weaker gravity swings it more slowly: ${say(r.shm.period, "s")}.`,
      },
      {
        title: "Only for small swings",
        settings: {},
        say:
          "The formula is an approximation for small angles. At {θ₀} = 10° it is only 0.19% off, so " +
          "nobody notices.",
        ask: "Set {θ₀} to 60°.",
        change: "theta0_deg",
        to: "60",
        reply: (r) =>
          `The formula still says ${say(r.shm.period, "s")}, but the true period is ` +
          `${say(r.shm.period_exact ?? 0, "s")}. That is ${percent(r.shm.period_error ?? 0)} off.`,
      },
    ],
  },
};

const BODIES = {
  "m₁": "orange",
  "m₂": "blue",
  "u₁": "orange",
  "u₂": "blue",
  "v₁": "orange",
  "v₂": "blue",
} as const;

export const COLLISION_LESSONS: Record<
  "collision_1d" | "explosion_1d" | "collision_2d",
  LessonPlan<FoundationsCollisionsResponse>
> = {
  collision_1d: {
    offer: "See what a crash can’t change, in 3 short steps.",
    tones: BODIES,
    steps: [
      {
        title: "Momentum",
        settings: {},
        say:
          "Momentum is mass × velocity. Before the crash only the left body has some: 1 × 4 = 4 " +
          "kg m/s. After it, −2 + 6 is still 4. A minus means to the left.",
        ask: "Make both bodies equal: set {m₂} to 1 kg.",
        change: "m2",
        to: "1",
        reply: (r) =>
          `They swap. The left one stops and the right one leaves at ${say(r.bodies[1]!.v[0]!, "m/s")}. ` +
          "The total momentum is still 4 kg m/s.",
      },
      {
        title: "Sticking together",
        settings: {},
        say:
          "This crash is elastic: the kinetic energy is 8 J before and 8 J after. Most real crashes " +
          "lose some. {e} says how bouncy it is: 1 is perfectly bouncy, 0 means they stick.",
        ask: "Make them stick: set {e} to 0.",
        change: "e",
        to: "0",
        reply: (r) =>
          "They move on together. The momentum is still 4 kg m/s, but only " +
          `${say(r.ke_after, "J")} of the 8 J is left. The rest became heat, sound and dents.`,
      },
      {
        title: "Why cars crumple",
        settings: {},
        say:
          "Each body pushes the other equally hard. Force × time is the impulse, the change in " +
          "momentum: 6 N s here. Over {Δt} = 0.1 s that is 60 N on average.",
        ask: "Make the crash last twice as long: set {Δt} to 0.2 s.",
        change: "contact_time",
        to: "0.2",
        reply: (r) =>
          "The same change in momentum now needs half the force: " +
          `${say(r.pulse.average_force, "N")}. Airbags and crumple zones work like this.`,
        show: "graphs",
      },
    ],
  },
  explosion_1d: {
    offer: "Push two bodies apart and see what stays zero, in 3 short steps.",
    tones: BODIES,
    steps: [
      {
        title: "Starting from nothing",
        settings: {},
        say:
          "Both start at rest, so the total momentum is 0. After the push the left one has −3 " +
          "kg m/s and the right one +3. Together that is still 0.",
        ask: "Send the left one off twice as fast: set {v₁} to −6 m/s.",
        change: "v1",
        to: "-6",
        reply: (r) =>
          `The right one goes twice as fast too: ${say(r.bodies[1]!.v[0]!, "m/s")}. The two still ` +
          "cancel.",
      },
      {
        title: "The lighter one flies faster",
        settings: {},
        say: "The left body has a third of the mass, and it leaves 3 times as fast.",
        ask: "Make them equal: set {m₂} to 1 kg.",
        change: "m2",
        to: "1",
        reply:
          "Equal masses leave equally fast. A gun is much heavier than its bullet, so it kicks back slowly.",
      },
      {
        title: "Already moving",
        settings: {},
        say: "A rocket works like this: it throws gas one way and gets pushed the other way.",
        ask: "Let them move together at 2 m/s first: set {u} to 2.",
        change: "u",
        to: "2",
        reply: (r) =>
          `The total is now ${say(r.p_before[0]!, "kg m/s")} before and after. The right one leaves at ` +
          `${say(r.bodies[1]!.v[0]!, "m/s")}, faster than it was going.`,
      },
    ],
  },
  collision_2d: {
    offer: "Handle a crash at an angle, one direction at a time, in 2 short steps.",
    tones: BODIES,
    steps: [
      {
        title: "Two sums, not one",
        settings: {},
        say:
          "Momentum is conserved along x and along y separately. Along x: 4 before, 2 + 2 after. " +
          "Along y: 0 before, 2 − 2 after.",
        ask: "Make the second body twice as heavy: set {m₂} to 2 kg.",
        change: "m2",
        to: "2",
        reply: (r) =>
          "It needs the same momentum, so it goes half as fast: " +
          `${say(r.bodies[1]!.v[0]!, "m/s")} along x and ${say(r.bodies[1]!.v[1]!, "m/s")} along y.`,
      },
      {
        title: "Was energy lost?",
        settings: {},
        say:
          "Kinetic energy has no direction, so you just add it up: 8 J before, 4 + 4 J after. This " +
          "one is elastic.",
        ask: "Let the first body leave at a smaller angle: set {v₁} along y to 1 m/s.",
        change: "v1y",
        to: "1",
        reply: (r) =>
          `Only ${say(r.ke_after, "J")} is left, so this one is inelastic. Momentum is still ` +
          "conserved both ways.",
      },
    ],
  },
};

export const GRAVITY_LESSONS: Record<
  "circular_orbit" | "field_on_line",
  LessonPlan<FoundationsGravityResponse>
> = {
  circular_orbit: {
    offer: "Find out why satellites don’t fall down, in 4 short steps.",
    steps: [
      {
        title: "Falling and missing",
        settings: {},
        say:
          "This is the space station, 420 km up. Gravity there is still 8.64 N/kg, so it falls all " +
          "the time. But it moves sideways at 7660 m/s, so it keeps missing the Earth.",
        ask: "Move it further out: set {r} to 1e7 m (10,000 km).",
        change: "r",
        to: "1e7",
        reply: (r) =>
          `Gravity is weaker there, ${say(r.orbit!.g_orbit, "N/kg")}, so it only needs ` +
          `${say(r.orbit!.speed, "m/s")} to stay up.`,
      },
      {
        title: "The time for one lap",
        settings: {},
        say:
          `The station goes round in ${minutes(5569.52)}. Further out a satellite moves more slowly ` +
          "and has further to go, so a lap takes much longer: {T}² grows with {r}³.",
        ask: "Put it where TV satellites are: set {r} to 42164000 m.",
        change: "r",
        to: "42164000",
        reply: (r) =>
          `One lap takes ${num(r.orbit!.period / 3600)} hours, as long as the Earth takes to turn. ` +
          "So the satellite stays above the same place.",
      },
      {
        title: "A lighter satellite",
        settings: {},
        say: "The station has a mass of 420,000 kg. An astronaut floats next to it.",
        ask: "Set {m} to 80 kg. Does the astronaut need another speed?",
        change: "m",
        to: "80",
        reply: (r) =>
          `No, the same ${say(r.orbit!.speed, "m/s")}. A smaller mass is pulled less, but is also ` +
          "easier to turn. That is why they float side by side.",
      },
      {
        title: "A heavier planet",
        settings: {},
        say: "The speed comes from the planet’s mass and the distance: {v} = √({G}{M} ÷ {r}).",
        ask: "Make the planet 4 times as heavy: set {M} to 2.3888e25 kg.",
        change: "big_m",
        to: "2.3888e25",
        reply: (r) => `The speed doubles to ${say(r.orbit!.speed, "m/s")}, because √4 = 2.`,
      },
    ],
  },
  field_on_line: {
    offer: "Look for the place where two pulls cancel, in 3 short steps.",
    steps: [
      {
        title: "Two pulls",
        settings: {},
        say:
          "The Earth pulls one way and the Moon the other. 346,000 km from the Earth they are equal, " +
          "so there is no pull at all. That point is close to the Moon, the weaker one.",
        ask: "Make the Moon as heavy as the Earth: set {M₂} to 5.972e24 kg.",
        change: "m2",
        to: "5.972e24",
        reply: (r) => `Now the point is exactly halfway, ${km(r.line!.null_point!)} from each.`,
      },
      {
        title: "Closer together",
        settings: {},
        say: "The point is 90% of the way from the Earth to the Moon.",
        ask: "Halve the distance: set {d} to 192200000 m.",
        change: "d",
        to: "192200000",
        reply: (r) =>
          `It moves to ${km(r.line!.null_point!)}, still 90% of the way. Only the two masses decide ` +
          "that share.",
      },
      {
        title: "The inverse square law",
        settings: {},
        say:
          "On the Earth’s surface gravity is 9.82 N/kg. It gets weaker with the square of the " +
          "distance to the centre.",
        ask: "Blow the Earth up to twice its radius with the same mass: set {R₁} to 12742000 m.",
        change: "r1",
        to: "12742000",
        reply: (r) =>
          `Twice as far from the centre is a quarter of the pull: ` +
          `${say(Math.abs(r.line!.g_surface_1), "N/kg")}.`,
      },
    ],
  },
};

export const DECAY_LESSON: LessonPlan<FoundationsDecayResponse> = {
  offer: "See how something random can still be predicted, in 3 short steps.",
  steps: [
    {
      title: "Nobody knows which one",
      settings: {},
      say:
        "Each unstable nucleus breaks up at a random moment. You can’t say which is next. But with " +
        "1000 of them, about half are always gone after the half-life {T½}: 10 s here.",
      ask: "Start with only 20 nuclei: change {N₀}.",
      change: "n0",
      to: "20",
      reply:
        "Now luck shows: the runs jump around and disagree. Each nucleus behaves as before. Large " +
        "numbers are what make decay predictable.",
    },
    {
      title: "Half, and half again",
      settings: {},
      say: "After one half-life 500 are left, after two 250. Every half-life halves what is left.",
      ask: "How many are left after 3 half-lives? Work it out, then set the run to 3.",
      change: "half_lives",
      to: "3",
      reply: (r) =>
        `1000 ÷ 2 ÷ 2 ÷ 2 = ${num(r.decay.expected_final)}. The random runs ended near it, at ` +
        `${num(r.decay.mean_final)} on average.`,
    },
    {
      title: "Decaying faster",
      settings: {},
      say:
        "The decay constant {λ} is the chance per second that a nucleus breaks up. {λ} = ln 2 ÷ " +
        "{T½} = 0.0693 per second.",
      ask: "Halve the half-life: set {T½} to 5 s.",
      change: "half_life",
      to: "5",
      reply: (r) =>
        `{λ} doubles to ${num(r.decay.decay_constant)} per second. The curve has the same shape, but ` +
        "gets there in half the time.",
    },
  ],
};

export const UNCERTAINTY_LESSON: LessonPlan<FoundationsUncertaintyResponse> = {
  offer: "Learn how sure you can be of a calculated result, in 3 short steps.",
  steps: [
    {
      title: "Multiplying",
      settings: {},
      say:
        "{a} is 10 ± 0.1, so it could be off by 1%. {b} is 5 ± 0.2, or 4%. When you multiply, the " +
        "percentages add: 5% of 50 is 2.5, so the answer is 50 ± 2.5.",
      ask: "Measure {b} more carefully: set {Δb} to 0.1.",
      change: "delta_b",
      to: "0.1",
      reply: (r) =>
        `1% + 2% = 3%, so now it is ${num(r.result.value)} ± ${num(r.result.ib_absolute)}. Improving ` +
        "your worst measurement helps the most.",
    },
    {
      title: "Adding",
      settings: {},
      say: "Adding works differently: you add the uncertainties themselves, not the percentages.",
      ask: "Change the operation to add.",
      change: "operation",
      to: "add",
      reply: (r) =>
        `0.1 + 0.2 = 0.3, so the answer is ${num(r.result.value)} ± ${num(r.result.ib_absolute)}. ` +
        "The same goes for subtracting.",
    },
    {
      title: "Powers",
      settings: { operation: "power" },
      say: "{a}² is {a} × {a}, so its percentage counts twice: 2 × 1% = 2%. The answer is 100 ± 2.",
      ask: "Cube it instead: set {n} to 3.",
      change: "exponent",
      to: "3",
      reply: (r) =>
        `3 × 1% = 3%: ${num(r.result.value)} ± ${num(r.result.ib_absolute)}. So measure most ` +
        "carefully what you will square or cube.",
    },
  ],
};

const POINTS = "1, 2.1, 0.3\n2, 3.9, 0.3\n3, 6.2, 0.3\n4, 7.8, 0.3\n";

export const GRAPHING_LESSON: LessonPlan<FoundationsGraphingResponse> = {
  offer: "Get a gradient with its uncertainty from a graph, in 3 short steps.",
  steps: [
    {
      title: "Steepest and flattest",
      settings: {},
      say:
        "Each line of the data is x, y and Δy. The error bar shows where y could really be. Any " +
        "line that goes through every bar could be the true one. The steepest and the flattest give " +
        "the gradient: 1.98 ± 0.12.",
      ask: "Make the last point less certain: change its Δy from 0.3 to 1.",
      change: "points",
      to: `${POINTS}5, 10.1, 1`,
      meets: (_, r) => r.result.n_points === 5 && r.result.gradient_uncertainty! > 0.12,
      reply: (r) =>
        `More lines fit now, so the uncertainty grows to ± ${num(r.result.gradient_uncertainty!)}.`,
    },
    {
      title: "A longer range",
      settings: {},
      say: "These points only cover x from 1 to 5, so the line can still tilt quite a bit.",
      ask: "Take one measurement far away: add the line 10, 20, 0.3 at the end.",
      change: "points",
      to: `${POINTS}5, 10.1, 0.3\n10, 20, 0.3`,
      meets: (_, r) => r.result.n_points === 6 && r.result.line_fits_all,
      reply: (r) =>
        "A line pinned down at both ends can’t tilt as much: the uncertainty falls to ± " +
        `${num(r.result.gradient_uncertainty!)}. Spread out your measurements.`,
    },
    {
      title: "When no line fits",
      settings: {},
      say: "A straight line passes through all five bars, so the data agree with a straight line.",
      ask: "Change the last y from 10.1 to 13.",
      change: "points",
      to: `${POINTS}5, 13, 0.3`,
      meets: (_, r) => !r.result.line_fits_all,
      reply:
        "No straight line goes through every bar now. Either that measurement went wrong, or the " +
        "link isn’t a straight line.",
    },
  ],
};

export const DESCRIPTIVE_LESSON: LessonPlan<DescriptiveResponse> = {
  offer: "Sum up a list of numbers in a few, in 4 short steps.",
  steps: [
    {
      title: "Two kinds of middle",
      settings: {},
      say:
        "These are ten test scores. The mean adds them up and divides by ten: 20.6. The median is " +
        "the middle one when they stand in order: 19. One very high score, 41, pulls the mean up.",
      ask: "Change the 41 to 25.",
      change: "values",
      to: "12, 15, 15, 17, 18, 20, 21, 23, 24, 25",
      meets: (_, r) => r.max === 25,
      reply: (r) =>
        `The mean drops to ${num(r.mean)}. The median stays at ${num(r.median)}: it doesn’t care how ` +
        "high the highest is.",
    },
    {
      title: "Outliers",
      settings: {},
      say:
        "The middle half of the scores lies between the quartiles 15 and 23. That width, 8, is the " +
        "interquartile range. Anything more than 1.5 × 8 = 12 beyond the quartiles is an outlier, " +
        "so 41 is one.",
      ask: "Change the 41 to 30. Is it still an outlier?",
      change: "values",
      to: "12, 15, 15, 17, 18, 20, 21, 23, 24, 30",
      meets: (_, r) => r.max === 30,
      reply: "No. The limit is 23 + 12 = 35, and 30 is below it.",
    },
    {
      title: "Everyone gets 5 more",
      settings: {},
      say: "The standard deviation σ says how far the scores usually are from the mean: 7.68 here.",
      ask: "The teacher adds 5 points to every score: set {b} to 5. What happens to σ?",
      change: "shift",
      to: "5",
      reply: (r) =>
        `Nothing, it stays ${num(r.transformed.standard_deviation)}. The mean goes up by 5 to ` +
        `${num(r.transformed.mean)}, but the scores are as spread out as before.`,
    },
    {
      title: "Everyone gets double",
      settings: {},
      say: "Now stretch the scores instead of moving them.",
      ask: "Multiply every score by 2: set {a} to 2.",
      change: "scale",
      to: "2",
      reply: (r) =>
        `Both double: the mean to ${num(r.transformed.mean)} and σ to ` +
        `${num(r.transformed.standard_deviation)}. The gaps between the scores doubled too.`,
    },
  ],
};

export const MARKET_LESSON: LessonPlan<MarketResponse> = {
  offer: "Find out how a price gets set, in 4 short steps.",
  steps: [
    {
      title: "Where the curves cross",
      settings: { demand_shift: "0" },
      say:
        "At a higher price people want to buy less and firms want to sell more. At $8 both want the " +
        "same amount, 600. That is the equilibrium.",
      ask: "It becomes fashionable: shift demand by 300.",
      change: "demand_shift",
      to: "300",
      reply: (r) =>
        "At every price people want 300 more. The price rises to " +
        `${money(r.after.equilibrium_price)} and ${num(r.after.equilibrium_quantity)} are sold.`,
    },
    {
      title: "Less to sell",
      settings: { demand_shift: "0" },
      say: "Now the buyers stay the same and something happens to the sellers.",
      ask: "A bad harvest: shift supply by −300.",
      change: "supply_shift",
      to: "-300",
      reply: (r) =>
        `The price rises to ${money(r.after.equilibrium_price)} again, but this time fewer are sold: ` +
        `${num(r.after.equilibrium_quantity)}. So a higher price alone doesn’t tell you what happened.`,
    },
    {
      title: "The wrong price",
      settings: { demand_shift: "0" },
      say: "What if sellers ask too much? You can look at any price, not only the equilibrium.",
      ask: "Examine a price $2 above equilibrium.",
      change: "price_gap",
      to: "2",
      reply: (r) =>
        `Firms make ${num(r.at_price.quantity_supplied)} but people buy only ` +
        `${num(r.at_price.quantity_demanded)}. The unsold 300 are a surplus, and sellers cut the ` +
        "price until it is gone.",
    },
    {
      title: "How much buyers care",
      settings: { demand_shift: "0" },
      say:
        "If the price goes up by 10%, people here buy 6.67% less. The price elasticity of demand, " +
        "PED, is −0.67. Between 0 and −1 is inelastic: buyers don’t react much.",
      ask: "Make them react twice as strongly: set {b} to 100.",
      change: "demand_slope",
      to: "100",
      reply: (r) =>
        `PED is now ${num(r.demand_elasticity!.ped_ib)}: elastic. A higher price would lose so many ` +
        "buyers that sellers earn less in total.",
    },
  ],
};

export const INTERVENTION_LESSON: LessonPlan<InterventionResponse> = {
  offer: "See what happens when a government changes a price, in 4 short steps.",
  steps: [
    {
      title: "Who really pays a tax",
      settings: {},
      say:
        "The price was $8. With a tax of $3, buyers pay $10 and sellers keep $7. So buyers carry $2 " +
        "of it and sellers $1, whoever hands over the money.",
      ask: "Double the tax: set {t} to $6.",
      change: "tax_per_unit",
      to: "6",
      reply: (r) =>
        `Buyers pay ${money(r.after.consumer_price)} and sellers keep ` +
        `${money(r.after.producer_price)}. The welfare lost goes from $150 to ` +
        `${money(r.after.deadweight_loss)}, 4 times as much.`,
    },
    {
      title: "Buyers who can’t do without",
      settings: {},
      say: "Buyers carry two thirds of this tax. Now take something they really need, like petrol: demand is more inelastic.",
      ask: "Make buyers react half as much to the price: set {b} to 25.",
      change: "demand_slope",
      to: "25",
      reply: (r) =>
        `They now carry ${percent(r.incidence!.consumer_share)}. Whoever reacts less to the price ` +
        "pays more of the tax.",
    },
    {
      title: "A maximum price",
      settings: { kind: "price_ceiling" },
      say:
        "Rent is too high, so the government allows at most $6 instead of $8. Now people want 700, " +
        "but only 400 are offered: a shortage of 300.",
      ask: "Raise the maximum price to $9.",
      change: "ceiling_price",
      to: "9",
      reply:
        "Nothing happens. The market price is $8, so a limit of $9 stops nobody. A maximum price " +
        "only works below the equilibrium.",
    },
    {
      title: "A minimum price",
      settings: { kind: "price_floor" },
      say:
        "To help farmers, the government sets a minimum of $10. Farmers grow 800, people buy 500, " +
        "and the government buys the 300 left over for $3000.",
      ask: "Lower the minimum price to $9.",
      change: "floor_price",
      to: "9",
      reply: (r) =>
        `Only ${num(-r.after.excess_demand)} are left over, and that costs ` +
        `${money(-r.after.government_balance)}. The closer to $8, the smaller the waste.`,
    },
  ],
};

export const INEQUALITY_LESSON: LessonPlan<InequalityResponse> = {
  offer: "Measure how unequal a country is, in 4 short steps.",
  steps: [
    {
      title: "The Lorenz curve",
      settings: { tax_rate: "0" },
      say:
        "Split the people into five equal groups, poorest first. The poorest fifth gets 6% of all " +
        "income, the richest 45%. The curve adds the shares up from the left.",
      ask: "Give every group the same: change the incomes to 20, 20, 20, 20, 20.",
      change: "income_shares",
      to: "20, 20, 20, 20, 20",
      meets: (_, r) => Math.abs(r.gini_before) < 1e-9,
      reply: "The curve becomes the straight diagonal: the line of perfect equality.",
    },
    {
      title: "The Gini coefficient",
      settings: { tax_rate: "0" },
      say:
        "The Gini coefficient turns the curve into one number: how far it hangs below the diagonal. " +
        "0 is perfect equality, 1 means one person has everything. Here it is 0.356.",
      ask: "Double the richest group’s income: change 45 to 90.",
      change: "income_shares",
      to: "6, 11, 16, 22, 90",
      meets: (_, r) => r.gini_before > 0.356,
      reply: (r) =>
        `It rises to ${num(r.gini_before)}, although nobody got poorer. Inequality is about shares, ` +
        "not amounts.",
    },
    {
      title: "Tax and give back",
      settings: { tax_rate: "0" },
      say: "Now the government taxes incomes and hands the money out again, the same to everyone.",
      ask: "Set the tax rate {t} to 0.2, which is 20%.",
      change: "tax_rate",
      to: "0.2",
      reply: (r) =>
        `The Gini falls to ${num(r.gini_after)}. The poorest group pays ` +
        `${num(r.groups[0]!.tax_paid)} and gets ${num(r.groups[0]!.transfer_received)} back. The ` +
        `richest pays ${num(r.groups[4]!.tax_paid)}.`,
    },
    {
      title: "The tax alone",
      settings: {},
      say: "Which part helped: the tax, or the money coming back?",
      ask: "Keep the tax but give nothing back: set {s} to 0.",
      change: "transfer_share",
      to: "0",
      reply: (r) =>
        `The Gini is ${num(r.gini_after)} again, as without any tax. Everyone loses the same 20%, so ` +
        "the shares don’t change. The money given back did it.",
    },
  ],
};
