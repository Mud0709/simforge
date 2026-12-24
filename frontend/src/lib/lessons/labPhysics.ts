/** Lessons of the Physics lab. */
import type {
  AngleSweepResponse,
  ChargedResponse,
  DiscsResponse,
  DragComparisonResponse,
  FigureEightResponse,
  GasResponse,
  IntegratorStudyResponse,
  LineResponse,
  OrbitIntegratorResponse,
  OscillatorIntegratorResponse,
  OscillatorResponse,
  PendulumResponse,
  PiResponse,
  ProjectileResponse,
  QuadraticAngleSweepResponse,
  QuadraticDragResponse,
  ResonanceSweepResponse,
  TwoBodyResponse,
} from "@/lib/api/client";
import { num, percent } from "@/lib/workspace/answers/words";
import { say } from "./say";
import type { LessonPlan } from "./types";

const m = (v: number) => say(v, "m");
const s = (v: number) => say(v, "s");
const mps = (v: number) => say(v, "m/s");
const deg = (v: number) => `${num(v)}°`;
const days = (seconds: number) => `${num(seconds / 86400)} days`;
const millionKm = (metres: number) => `${num(metres / 1e9)} million km`;

const NO_AIR = { drag_coefficient: "0" };

export const PROJECTILE_LESSON: LessonPlan<ProjectileResponse> = {
  offer: "Learn what shapes the path of a thrown ball, in 5 short steps.",
  steps: [
    {
      title: "Two motions at once",
      settings: NO_AIR,
      say:
        "There is no air here yet. The ball moves sideways at a steady speed while gravity slows " +
        "its climb and then pulls it down. It lands 40.8 m away after 2.88 s.",
      ask: "Throw it more steeply: set {θ} to 60°. Does it stay up longer? Does it go further?",
      change: "launch_angle_deg",
      to: "60",
      reply: (r) =>
        `It stays up longer, ${s(r.numerical.flight_time)}, but lands closer, at ` +
        `${m(r.numerical.range)}. More of the speed goes up and less goes sideways.`,
    },
    {
      title: "Two angles, one spot",
      settings: { ...NO_AIR, launch_angle_deg: "60" },
      say: "At 60° the ball lands 35.3 m away.",
      ask: "Now throw it low: set {θ} to 30°.",
      change: "launch_angle_deg",
      to: "30",
      reply: (r) =>
        `The same spot: ${m(r.numerical.range)}. With no air, two angles that add up to 90° land ` +
        "together. 45° is in the middle and goes furthest.",
    },
    {
      title: "Does a heavy ball fall faster?",
      settings: NO_AIR,
      say: "Gravity pulls harder on a heavy ball, but a heavy ball is also harder to move.",
      ask: "Make it 5 times as heavy: set {m} to 5 kg. Guess first.",
      change: "mass",
      to: "5",
      reply: (r) =>
        `Nothing changes: still ${m(r.numerical.range)} and ${s(r.numerical.flight_time)}. The two ` +
        "effects cancel exactly.",
    },
    {
      title: "Now add air",
      settings: NO_AIR,
      say: "Air pushes back against the ball the whole way. {b} says how strongly.",
      ask: "Turn the air on: set {b} to 0.1 kg/s.",
      change: "drag_coefficient",
      to: "0.1",
      reply: (r) =>
        `It lands at ${m(r.numerical.range)} instead of 40.8 m, and hits the ground at ` +
        `${mps(r.numerical.impact_speed)} instead of 20 m/s. The path is no longer symmetrical.`,
    },
    {
      title: "Now mass matters",
      settings: {},
      say: "With air, the 1 kg ball lands at 34.1 m.",
      ask: "Make it heavier again: set {m} to 5 kg.",
      change: "mass",
      to: "5",
      reply: (r) =>
        `This time it goes further: ${m(r.numerical.range)}. The push of the air depends on size and ` +
        "speed, not mass, so a heavy ball is slowed less by the same push.",
    },
  ],
};

export const QUADRATIC_LESSON: LessonPlan<QuadraticDragResponse> = {
  offer: "Learn what real air does to a fast ball, in 3 short steps.",
  steps: [
    {
      title: "Faster means much more drag",
      settings: {},
      say:
        "Real air pushes back with the speed squared: twice as fast, 4 times the push. Here it takes " +
        "the range from 40.8 m down to 31.3 m, about a quarter.",
      ask: "Throw twice as fast: set {v₀} to 40 m/s. How much does the air take now?",
      change: "initial_speed",
      to: "40",
      reply: (r) =>
        `About half: ${m(r.numerical.range)} instead of ${m(r.vacuum.range)} with no air.`,
    },
    {
      title: "Heavy balls hardly notice",
      settings: {},
      say: "The push of the air is the same for a light ball and a heavy one of the same size.",
      ask: "Make it 4 times as heavy: set {m} to 4 kg.",
      change: "mass",
      to: "4",
      reply: (r) =>
        `It flies ${m(r.numerical.range)}, close to the ${m(r.vacuum.range)} without air. The same ` +
        "push slows a heavy ball less.",
    },
    {
      title: "A top speed",
      settings: { launch_height: "50", launch_angle_deg: "0", drag_constant: "0.05" },
      say:
        "A falling ball speeds up until the air pushes as hard as gravity pulls. Then it stops " +
        "speeding up. Here that top speed is 14.0 m/s, and it lands at 13.9 m/s.",
      ask: "Drop a heavier one: set {m} to 4 kg.",
      change: "mass",
      to: "4",
      reply: (r) =>
        `The top speed doubles to ${mps(r.terminal_speed ?? 0)}, not 4 times, because of the square. ` +
        `This ball lands at ${mps(r.numerical.impact_speed)}, and sooner.`,
    },
  ],
};

export const BEST_ANGLE_LESSON: LessonPlan<AngleSweepResponse> = {
  offer: "Find the best angle to throw at, in 3 short steps.",
  steps: [
    {
      title: "Every angle at once",
      settings: NO_AIR,
      say:
        "The page throws the ball at every angle from 0° to 90° and marks the one that goes furthest. " +
        "With no air that is 45°.",
      ask: "Throw twice as fast: set {v₀} to 40 m/s. Does the best angle move?",
      change: "initial_speed",
      to: "40",
      reply: (r) =>
        `No, still ${deg(r.best_angle_deg)}. But the ball goes 4 times as far: ${m(r.best_range)}.`,
    },
    {
      title: "From a height",
      settings: NO_AIR,
      say: "45° is best only when the ball lands at the height it left from.",
      ask: "Throw from higher up: set {h} to 10 m. Should you aim higher or lower?",
      change: "launch_height",
      to: "10",
      reply: (r) =>
        `Lower: ${deg(r.best_angle_deg)}. The fall already gives you time in the air, so more of the ` +
        "speed can go sideways.",
    },
    {
      title: "With air",
      settings: {},
      say: "A little air already moves the best angle to 42.5°.",
      ask: "Add more: set {b} to 0.5 kg/s.",
      change: "drag_coefficient",
      to: "0.5",
      reply: (r) =>
        `${deg(r.best_angle_deg)}. Air slows the ball for as long as it flies, so a lower, shorter ` +
        "flight wins.",
    },
  ],
};

export const BEST_ANGLE_AIR_LESSON: LessonPlan<QuadraticAngleSweepResponse> = {
  offer: "Find the best angle in real air, in 3 short steps.",
  steps: [
    {
      title: "Below 45°",
      settings: {},
      say: "The dashed curve has no air and is best at 45°. The other curve has air and is best at 43.0°.",
      ask: "Make the air push harder: set {c} to 0.05 kg/m.",
      change: "drag_constant",
      to: "0.05",
      reply: (r) =>
        `The best angle drops to ${deg(r.best_angle_deg)}, and the ball only goes ` +
        `${m(r.best_range)}. A lower throw spends less time fighting the air.`,
    },
    {
      title: "Throw harder, aim lower",
      settings: {},
      say: "Real air pushes back with the speed squared, so a fast ball feels it most.",
      ask: "Throw twice as fast: set {v₀} to 40 m/s.",
      change: "initial_speed",
      to: "40",
      reply: (r) => `Aim lower: ${deg(r.best_angle_deg)} instead of 43.0°.`,
    },
    {
      title: "Heavy balls again",
      settings: {},
      say: "What matters is how strong the push of the air is next to the ball's weight.",
      ask: "Make the ball heavier: set {m} to 4 kg.",
      change: "mass",
      to: "4",
      reply: (r) => `Back to ${deg(r.best_angle_deg)}, almost the 45° of no air at all.`,
    },
  ],
};

const flight = (r: DragComparisonResponse, air: string) => r.flights.find((f) => f.air === air)!;

export const DRAG_COMPARISON_LESSON: LessonPlan<DragComparisonResponse> = {
  offer: "Compare the two laws of air resistance, in 2 short steps.",
  steps: [
    {
      title: "Three balls, one throw",
      settings: { drag_share: "0.05" },
      say:
        "One ball has no air. For the second the push of the air grows in step with the speed. For the " +
        "third it grows with the speed squared. With this little air they land at 91.7, 87.6 and 88.3 m.",
      ask: "Make the push at launch as strong as the ball's weight: set drag at launch to 1.",
      change: "drag_share",
      to: "1",
      reply: (r) =>
        `Now they split: ${m(flight(r, "linear").range)} and ${m(flight(r, "quadratic").range)}. Both ` +
        "start with the same push. As the ball slows, the squared one fades faster, so that ball " +
        "goes further.",
    },
    {
      title: "Which way to aim",
      settings: {},
      say:
        "Each ball has its own best angle: 45° with no air, 35.6° for drag in step with the speed and " +
        "41.0° for speed squared.",
      ask: "Add much more air: set drag at launch to 4.",
      change: "drag_share",
      to: "4",
      reply: (r) =>
        `The best angles drop to ${deg(flight(r, "linear").best_angle_deg)} and ` +
        `${deg(flight(r, "quadratic").best_angle_deg)}. The more air, the lower you should throw.`,
      show: "graphs",
    },
  ],
};

/** The study's error for a method at its longest step. */
const worst = (r: IntegratorStudyResponse, method: string) =>
  r.results.find((x) => x.method === method)!.runs[0]!.max_position_error ?? 0;

export const INTEGRATOR_LESSON: LessonPlan<IntegratorStudyResponse> = {
  offer: "Learn how a computer works out a path step by step, in 2 short steps.",
  steps: [
    {
      title: "A path made of steps",
      settings: { steps: "0.4, 0.2" },
      say:
        "A computer can't follow the ball smoothly. It works out where the ball is, jumps one time " +
        "step, and works it out again. Euler's method is the simplest way: it goes straight on " +
        "for the whole step.",
      ask: "Use steps half as long: set the time steps to 0.2, 0.1.",
      change: "steps",
      to: "0.2, 0.1",
      reply: (r) =>
        `Look at Euler: with 0.2 s steps it is up to ${m(worst(r, "euler"))} off. With 0.1 s it is ` +
        `${m(r.results.find((x) => x.method === "euler")!.runs[1]!.max_position_error ?? 0)}. Half the ` +
        "step, about half the error.",
    },
    {
      title: "A better method",
      settings: { steps: "0.2, 0.1" },
      say:
        "Runge-Kutta (RK4) looks at the motion 4 times in every step. With the same 0.2 s steps it is " +
        "off by 0.15 mm, where Euler is off by 1.10 m.",
      ask: "Halve the steps again: set them to 0.1, 0.05.",
      change: "steps",
      to: "0.1, 0.05",
      reply: (r) =>
        `Euler's error halves to ${m(worst(r, "euler"))}. RK4's gets ` +
        `${num(1.4952426322218927e-4 / worst(r, "rk4"), 2)} times smaller. That is why it is worth ` +
        "the extra work.",
      show: "graphs",
    },
  ],
};

export const PENDULUM_LESSON: LessonPlan<PendulumResponse> = {
  offer: "Learn what sets the time of a swing, in 4 short steps.",
  steps: [
    {
      title: "A small swing",
      settings: { theta0_deg: "10" },
      say:
        "The period is the time to swing there and back: 2.01 s for this 1 m rod. For small swings it " +
        "is 2π√({L} ÷ {g}).",
      ask: "Make the rod 4 times as long: set {L} to 4 m.",
      change: "length",
      to: "4",
      reply: (r) =>
        `The period doubles to ${s(r.pendulum.period)}, not 4 times, because of the square root.`,
    },
    {
      title: "Does weight matter?",
      settings: { theta0_deg: "10" },
      say: "The mass {m} is not in that formula.",
      ask: "Check it: set {m} to 2 kg, 10 times as heavy.",
      change: "mass",
      to: "2",
      reply: (r) =>
        `Still ${s(r.pendulum.period)}. Gravity pulls 10 times as hard on something 10 times as hard ` +
        "to move.",
    },
    {
      title: "Bigger swings take longer",
      settings: { theta0_deg: "10" },
      say: "The formula is for small angles. Up to about 10° it is off by less than 0.2%.",
      ask: "Let go from the side: set {θ} to 90°.",
      change: "theta0_deg",
      to: "90",
      reply: (r) =>
        `Now the swing takes ${s(r.pendulum.period)}, ${percent(r.pendulum.period_ratio - 1)} longer ` +
        "than the formula says.",
    },
    {
      title: "Almost upside down",
      settings: {},
      say: "From 120° one swing takes 2.75 s.",
      ask: "Let go from almost straight up: set {θ} to 179°.",
      change: "theta0_deg",
      to: "179",
      reply: (r) =>
        `${s(r.pendulum.period)}. Near the top gravity pulls almost straight along the rod, so the ` +
        "bob hardly starts to move. It spends most of its time up there.",
    },
  ],
};

export const CHARGED_LESSON: LessonPlan<ChargedResponse> = {
  offer: "Learn why a magnet makes a charge go round, in 3 short steps.",
  steps: [
    {
      title: "Always pushed sideways",
      settings: {},
      say:
        "A magnetic field pushes a moving charge at right angles to its motion. So the charge turns " +
        "but never speeds up or slows down, and turning steadily makes a circle. This one is 2.09 cm " +
        "in radius.",
      ask: "Use a magnet twice as strong: set {B} to 1 T.",
      change: "field",
      to: "1",
      reply: (r) =>
        `It is pushed twice as hard, so it turns in a circle half as big: ` +
        `${say(r.motion.radius * 100, "cm")}.`,
    },
    {
      title: "Faster, but not sooner",
      settings: {},
      say: "Once round takes 131 ns, or 131 billionths of a second.",
      ask: "Double the speed: set {v} to 2000000 m/s. Is it back sooner?",
      change: "speed",
      to: "2000000",
      reply: (r) =>
        `No, still ${say(r.motion.period * 1e9, "ns")}. The circle is twice as big, ` +
        `${say(r.motion.radius * 100, "cm")}, so it has twice as far to go.`,
    },
    {
      title: "Turn it round",
      settings: {},
      say: "The direction of the push depends on the sign of the charge. A proton goes clockwise here.",
      ask: "Make the charge negative: set {q} to −1.",
      change: "charge",
      to: "-1",
      meets: (v) => v < 0,
      reply: (r) =>
        `It goes ${r.motion.direction}, on a circle of the same size. That is how a detector tells ` +
        "positive particles from negative ones.",
    },
  ],
};

export const PI_LESSON: LessonPlan<PiResponse> = {
  offer: "See two blocks count out π, in 3 short steps.",
  steps: [
    {
      title: "Count the hits",
      settings: { digits: "1" },
      say:
        "A block slides into a small one that has a wall behind it. Nothing is lost to friction or in " +
        "the hits. With two equal blocks there are 3 hits, counting the wall.",
      ask: "Make the big block 100 times as heavy as the small one: set {n} to 2.",
      change: "digits",
      to: "2",
      reply: (r) =>
        `${r.collisions} hits: the first two digits of π, 3.1. The small block has to bounce back and ` +
        "forth many times to turn the heavy one round.",
    },
    {
      title: "Does the speed matter?",
      settings: { digits: "2" },
      say: "31 hits in 3.63 s.",
      ask: "Send the big block in twice as fast: set {v} to 2 m/s. More hits, or fewer?",
      change: "speed",
      to: "2",
      reply: (r) =>
        `The same ${r.collisions}. Everything just happens twice as fast: the last hit is at ` +
        `${s(r.last_collision)}. Only the masses set the count.`,
    },
    {
      title: "One more digit",
      settings: { digits: "2" },
      say: "Every time the big block gets 100 times heavier, the count gains a digit.",
      ask: "Go for 3 digits: set {n} to 3.",
      change: "digits",
      to: "3",
      reply: (r) =>
        `${r.collisions}. π turns up because, on a graph of the two speeds, every hit steps round a ` +
        "circle by the same small angle.",
    },
  ],
};

export const FIGURE_EIGHT_LESSON: LessonPlan<FigureEightResponse> = {
  offer: "Learn why three stars rarely keep to a path, in 3 short steps.",
  steps: [
    {
      title: "Three stars, one path",
      settings: {},
      say:
        "Each star is pulled by the other two. Three stars usually end in chaos, but three equal ones " +
        "started just right chase each other along a figure of eight. One loop takes 1.01 years.",
      ask: "Make the eight 4 times as big: set {a} to 4 au.",
      change: "size",
      to: "4",
      reply: (r) =>
        `One loop now takes ${num(r.motion.period)} years, 8 times as long. The path is 4 times longer, ` +
        "and further apart they pull less, so they also move at half the speed.",
    },
    {
      title: "A small push",
      settings: { loops: "15" },
      say: "Will it last if the start is not quite right?",
      ask: "Start star 1 a little too far out: set it to 1%.",
      change: "nudge",
      to: "1",
      reply: (r) =>
        `They stay on an eight for all ${r.motion.loops_on_the_eight} loops, but the eight itself ` +
        `slowly turns, by ${deg(Math.abs(r.motion.turned ?? 0))} in all.`,
    },
    {
      title: "Unequal stars",
      settings: {},
      say: "The path needs three equal stars.",
      ask: "Make star 1 just 5% heavier: set its mass to 1.05.",
      change: "mass_ratio",
      to: "1.05",
      reply: (r) =>
        r.motion.kept_the_eight
          ? "The eight holds."
          : "The eight breaks up. Two stars pass so close that they fling each other away. Small " +
            "differences growing like this is what chaos means.",
    },
  ],
};

export const OSCILLATOR_LESSON: LessonPlan<OscillatorResponse> = {
  offer: "Learn how a spring swings, dies out and resonates, in 4 short steps.",
  steps: [
    {
      title: "The natural swing",
      settings: { damping_coefficient: "0" },
      say:
        "The spring always pulls the block back to the middle, but it arrives with speed and goes past. " +
        "With no friction this never stops. Once there and back takes 1.26 s.",
      ask: "Make the block 4 times as heavy: set {m} to 4 kg.",
      change: "mass",
      to: "4",
      reply: (r) =>
        `Each swing takes twice as long, ${s(r.derived.damped_period ?? 0)}. A heavier block is ` +
        "slower to turn round.",
    },
    {
      title: "Friction",
      settings: {},
      say: "Friction takes a little energy out of every swing, so each one is smaller than the last.",
      ask: "Add a lot of friction: set {b} to 10 kg/s.",
      change: "damping_coefficient",
      to: "10",
      meets: (v) => v >= 10,
      reply:
        "It no longer swings. It just goes back to the middle and stops there. Car suspension and " +
        "door closers are built close to this.",
    },
    {
      title: "Push it in time",
      settings: { drive_amplitude: "1", drive_angular_frequency: "2" },
      say:
        "Now something pushes the block back and forth, slower than it would swing by itself. It settles " +
        "to swings of 4.76 cm.",
      ask: "Push at its own pace: set {ω} to 5 rad/s.",
      change: "drive_angular_frequency",
      to: "5",
      reply: (r) =>
        `With the same push the swings grow to ${say((r.steady_state?.amplitude ?? 0) * 100, "cm")}. ` +
        "Every push now arrives just when it helps. This is resonance.",
    },
    {
      title: "What limits it",
      settings: { drive_amplitude: "1" },
      say: "The swings stop growing when friction takes out as much energy as the pushes put in.",
      ask: "Double the friction: set {b} to 1 kg/s.",
      change: "damping_coefficient",
      to: "1",
      reply: (r) =>
        `They settle at half the size: ${say((r.steady_state?.amplitude ?? 0) * 100, "cm")} instead ` +
        "of 40 cm.",
    },
  ],
};

export const RESONANCE_LESSON: LessonPlan<ResonanceSweepResponse> = {
  offer: "Find the rate that makes a spring swing most, in 3 short steps.",
  steps: [
    {
      title: "One dot per push rate",
      settings: {},
      say:
        "Each dot pushes the same block at a different rate and measures how far it ends up swinging. " +
        "The peak is resonance: 20.1 cm at 4.95 rad/s, close to the block's own pace.",
      ask: "Use a spring 4 times as stiff: set {k} to 100 N/m.",
      change: "spring_constant",
      to: "100",
      reply: (r) =>
        `The peak moves to ${say(r.peak.angular_frequency, "rad/s")}. A stiffer spring swings faster by ` +
        "itself, so you have to push faster too.",
    },
    {
      title: "Friction flattens it",
      settings: {},
      say: "Friction decides how tall and narrow the peak is.",
      ask: "Double it: set {b} to 2 kg/s.",
      change: "damping_coefficient",
      to: "2",
      reply: (r) =>
        `The peak falls to ${say(r.peak.amplitude * 100, "cm")} and spreads out. That is why tall ` +
        "buildings have dampers.",
    },
    {
      title: "Push harder",
      settings: {},
      say: "Does a harder push change the best rate?",
      ask: "Push twice as hard: set {F} to 2 N.",
      change: "drive_amplitude",
      to: "2",
      reply: (r) =>
        `The swings double to ${say(r.peak.amplitude * 100, "cm")}, but the peak stays at ` +
        `${say(r.peak.angular_frequency, "rad/s")}. The push sets the size, the block and spring set the rate.`,
    },
  ],
};

const energyOf = (r: OscillatorIntegratorResponse, method: string) =>
  r.energy.find((e) => e.method === method)!;

export const OSCILLATOR_INTEGRATOR_LESSON: LessonPlan<OscillatorIntegratorResponse> = {
  offer: "See a computer create energy out of nothing, in 2 short steps.",
  steps: [
    {
      title: "Energy from nowhere",
      settings: { periods: "5" },
      say:
        "A spring with no friction keeps its energy for ever. But a computer moves in small steps, and " +
        "Euler's method overshoots a little in each one. After 5 swings it has 2,000 times the energy " +
        "it started with.",
      ask: "Halve the step: set {Δt} to 0.025 s.",
      change: "energy_dt",
      to: "0.025",
      reply: (r) =>
        `Better, but still ${num(energyOf(r, "euler").final_energy_ratio ?? 0, 2)} times too much. ` +
        "Smaller steps delay the problem. They don't cure it.",
      show: "graphs",
    },
    {
      title: "Which method lasts?",
      settings: { periods: "5" },
      say:
        "The other three look fine after 5 swings. RK4 has lost only 0.042% of the energy. Velocity Verlet " +
        "is up to 1.6% off within a swing, then comes back.",
      ask: "Watch for longer: set the periods to 200.",
      change: "periods",
      to: "200",
      reply: (r) =>
        `RK4 has now lost ${percent(1 - (energyOf(r, "rk4").final_energy_ratio ?? 1))} and keeps losing. ` +
        `Verlet is still at most ${percent(energyOf(r, "velocity_verlet").max_relative_energy_error ?? 0)} ` +
        "off: it wobbles but doesn't drift.",
      show: "graphs",
    },
  ],
};

export const ORBIT_LESSON: LessonPlan<TwoBodyResponse> = {
  offer: "Learn why planets don't fall into the Sun, in 3 short steps.",
  steps: [
    {
      title: "Falling, and missing",
      settings: {},
      say:
        "The Sun pulls the Earth towards it all the time. The Earth does fall, but it also moves sideways " +
        "so fast that it keeps missing. Once round takes 365 days.",
      ask: "Start it slower: set {v} to 25 km/s.",
      change: "vy0",
      to: "25000",
      reply: (r) =>
        `It falls in to ${millionKm(r.elements.periapsis)} from the Sun, picks up speed on the way, and ` +
        "swings back out. The orbit is now a clear ellipse.",
    },
    {
      title: "Faster, but a longer year",
      settings: { duration: "80000000" },
      say: "More speed at the start does not mean getting round sooner.",
      ask: "Start it faster: set {v} to 36 km/s.",
      change: "vy0",
      to: "36000",
      reply: (r) =>
        `It now climbs out to ${millionKm(r.elements.apoapsis)}, slowing down as it goes, and one trip ` +
        `takes ${days(r.elements.period)}. From ${say(r.elements.escape_speed0 / 1000, "km/s")} up it would never come back.`,
    },
    {
      title: "The Sun moves too",
      settings: {},
      say:
        "The Earth pulls on the Sun just as hard as the Sun pulls on the Earth. But the Sun is so heavy " +
        "that it moves only about 450 km.",
      ask: "Make body 2 heavy: set {m₂} to 80000 Earth masses.",
      change: "m2",
      to: "4.77776e29",
      meets: (v) => v > 1e29,
      reply:
        "Now both go round a point between them. Astronomers find planets of other stars by looking for " +
        "this wobble.",
    },
  ],
};

const runOf = (r: OrbitIntegratorResponse, method: string) =>
  r.runs.find((x) => x.method === method)!;

export const ORBIT_INTEGRATOR_LESSON: LessonPlan<OrbitIntegratorResponse> = {
  offer: "See which method can keep a planet in orbit, in 2 short steps.",
  steps: [
    {
      title: "A planet that drifts away",
      settings: { steps: "100", orbits: "5" },
      say:
        "The computer moves the planet in 100 steps per orbit. Euler's method goes straight on for each " +
        "step, so it always ends up a little too far out. After 5 orbits its energy is 58% wrong.",
      ask: "Take 10 times as many steps: set the steps per orbit to 1000.",
      change: "steps",
      to: "1000",
      reply: (r) =>
        `Still ${percent(runOf(r, "euler").max_abs_energy_error ?? 0)} wrong, for 10 times the work. The ` +
        "other three stay on the orbit.",
    },
    {
      title: "Accurate, or safe for longer?",
      settings: { steps: "100" },
      say:
        "After 20 orbits RK4 is the most accurate. But its energy error, 3.5 parts in a million, grows with " +
        "every orbit. Velocity Verlet's is bigger, 70 parts in a million.",
      ask: "Go 5 times as long: set the orbits to 100.",
      change: "orbits",
      to: "100",
      reply: (r) =>
        `RK4's error is now ${num((runOf(r, "rk4").max_abs_energy_error ?? 0) * 1e6, 2)} parts in a ` +
        `million, 5 times as big. Verlet's is still ` +
        `${num((runOf(r, "velocity_verlet").max_abs_energy_error ?? 0) * 1e6, 2)}. For very long runs, ` +
        "an error that doesn't grow wins.",
      show: "graphs",
    },
  ],
};

/** The two-block start the lessons use: block 2 waits, block 1 comes in at 2 m/s. */
const WAITING = { "b1-v0": "2", "b2-mass": "1", "b2-v0": "0" };

export const LINE_LESSON: LessonPlan<LineResponse> = {
  offer: "Learn what a collision can and can't change, in 4 short steps.",
  steps: [
    {
      title: "A perfect swap",
      settings: WAITING,
      say:
        "Two equal blocks. Block 1 comes in at 2 m/s, stops dead, and block 2 leaves at 2 m/s. " +
        "The motion is handed over.",
      ask: "Make block 2 three times as heavy: set its {m} to 3 kg.",
      change: "b2-mass",
      to: "3",
      reply: (r) =>
        `Block 1 now bounces back at ${mps(Math.abs(r.v_end[0]!))} and block 2 moves off at ` +
        `${mps(r.v_end[1]!)}.`,
    },
    {
      title: "What is always kept",
      settings: WAITING,
      say:
        "Momentum is mass times velocity. Add up both blocks and you get 2 kg m/s, before and after. " +
        "Kinetic energy is kept here too, because the blocks bounce perfectly.",
      ask: "Make them stick together: set {e} to 0.",
      change: "restitution",
      to: "0",
      reply: (r) =>
        `They leave together at ${mps(r.v_end[1]!)}. The momentum is still ${say(r.p_end, "kg m/s")}, but ` +
        `the kinetic energy fell from ${say(r.ke0, "J")} to ${say(r.ke_end, "J")}. It went into heat and dents.`,
    },
    {
      title: "Hit by something heavy",
      settings: WAITING,
      say: "How fast can the waiting block be sent off?",
      ask: "Make block 1 nine times as heavy: set its {m} to 9 kg.",
      change: "b1-mass",
      to: "9",
      reply: (r) =>
        `Block 2 leaves at ${mps(r.v_end[1]!)}, faster than the block that hit it. The heavier the ` +
        "hitter the closer this gets to twice its speed, but never more.",
    },
    {
      title: "A wall changes the sum",
      settings: { ...WAITING, duration: "5" },
      say: "The total momentum stays the same only while nothing outside pushes on the blocks.",
      ask: "Put a wall on the right: set it at 8 m.",
      change: "right_wall",
      to: "8",
      reply: (r) =>
        `The total goes from 2 to ${say(r.p_end, "kg m/s")}. The wall pushed the block back, and the wall is ` +
        "outside the system.",
    },
  ],
};

/** The angle between the two discs' paths after the hit. */
function parted(r: DiscsResponse) {
  const [a, b] = r.v_end as [number[], number[]];
  const [ax, ay, bx, by] = [a[0]!, a[1]!, b[0]!, b[1]!];
  const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Long enough for the hit, too short to reach a wall. */
const ONE_HIT = { duration: "2" };

export const DISCS_LESSON: LessonPlan<DiscsResponse> = {
  offer: "Learn what happens when a hit is off centre, in 3 short steps.",
  steps: [
    {
      title: "Off centre",
      settings: ONE_HIT,
      say:
        "Disc 1 hits disc 2 a little above its centre, so one goes up and the other goes down. The two " +
        "upward and downward parts cancel: there was none before the hit.",
      ask: "Line them up: set disc 2's centre y₀ to 2.5 m.",
      change: "d2-y0",
      to: "2.5",
      reply: (r) =>
        `A head-on hit. Disc 1 stops and disc 2 leaves with all of the ${mps(r.v_end[1]![0]!)}, as on a line.`,
    },
    {
      title: "Always a right angle",
      settings: ONE_HIT,
      say:
        "With two equal discs that bounce perfectly, one of them at rest, the two paths always part at 90°. " +
        "Pool players use this.",
      ask: "Make disc 2 heavier: set its {m} to 3 kg.",
      change: "d2-mass",
      to: "3",
      reply: (r) => `Now they part at ${deg(parted(r))}. The right angle needs equal masses.`,
    },
    {
      title: "Lose some bounce",
      settings: ONE_HIT,
      say: "Before the hit there are 2 kg m/s of momentum to the right and 2 J of kinetic energy.",
      ask: "Make the discs less bouncy: set {e} to 0.5.",
      change: "restitution",
      to: "0.5",
      reply: (r) =>
        `The momentum is still ${say(r.p_end[0]!, "kg m/s")}. The kinetic energy drops to ` +
        `${say(r.ke_end, "J")}.`,
    },
  ],
};

/** Fewer collisions than the page's own run, so a step answers in a moment. */
const SHORT = { max_events: "20000" };
/** The mean speed of a gas in two dimensions, √(πkT / 2m). */
const meanSpeed = (kelvin: number, kg: number) =>
  Math.sqrt((Math.PI * 1.380649e-23 * kelvin) / (2 * kg));

export const GAS_LESSON: LessonPlan<GasResponse> = {
  offer: "Learn what heat and pressure are made of, in 3 short steps.",
  steps: [
    {
      title: "Hot means fast",
      settings: SHORT,
      say:
        "These are 40 argon atoms in a flat box. Temperature is a measure of how much energy their motion " +
        "has. At 300 K, a warm room, their average speed is about 313 m/s.",
      ask: "Make it 4 times as hot: set {T} to 1200 K. Are they 4 times as fast?",
      change: "temperature",
      to: "1200",
      reply: (r) =>
        `Only twice, about ${mps(meanSpeed(r.temperature, r.species[0]!.mass))}. The energy goes with the ` +
        "speed squared.",
    },
    {
      title: "Pressure is atoms hitting walls",
      settings: SHORT,
      say:
        "The ideal gas law treats atoms as points with no size. Real ones take up room. Here the pressure " +
        "is 2.0% above what that law says.",
      ask: "Make the atoms twice as big: set {R} to 0.376 nm.",
      change: "radius",
      to: "3.76e-10",
      reply: (r) =>
        `Now it is ${percent((r.z ?? 1) - 1)} above. With less free room they bounce more often, so the simple law ` +
        "works best for small atoms far apart.",
    },
    {
      title: "Nobody keeps the same speed",
      settings: SHORT,
      say: "The speeds are not all equal: a few atoms are slow, most are in the middle and a few are very fast.",
      ask: "Start every atom at exactly the same speed. Pick that under starting speeds.",
      change: "start",
      to: "equal_speeds",
      reply: (r) =>
        (r.t_equilibrated === null
          ? "The same spread comes back. "
          : `After ${say(r.t_equilibrated * 1e9, "ns")} the same spread is back. `) +
        "Every collision passes energy from one atom to another, and this spread is where it always ends up.",
      show: "graphs",
    },
  ],
};
