/** Lessons of the IB physics pages for HL: rotation, relativity, heat engines, induction, quanta. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import type { LessonPlan } from "./types";

type Plan<K extends keyof KitResponses> = LessonPlan<KitResponses[K]>;

export const rotation: Plan<"physics.foundations.rotation"> = {
  offer: "See why shape decides a race down a slope, in 4 short steps.",
  steps: [
    {
      title: "Grip makes it turn",
      settings: { friction: "0" },
      say:
        "This slope is perfect ice. The ball slides down like a box and doesn’t turn at all. To start " +
        "turning, a body needs a force that acts away from its centre: a torque.",
      ask: "Give it grip: set {μ} to 0.6.",
      change: "friction",
      to: "0.6",
      reply: (r) =>
        "Now friction pulls backwards on the edge, and the ball rolls. It arrives with only " +
        `${num(r.result.slope!.speed)} m/s, because part of the energy goes into turning.`,
    },
    {
      title: "Size doesn’t matter",
      settings: {},
      say:
        "A heavier ball is harder to turn, but gravity also pulls it more. Both effects are equally " +
        "strong, so they cancel, just as in free fall. The same goes for the radius.",
      ask: "Test it: make the ball four times as heavy. Set {m} to 20.",
      change: "mass",
      to: "20",
      reply: (r) =>
        `It still takes ${num(r.result.slope!.time)} s. Only the shape can change that: a hoop has ` +
        "all of its mass at the rim, so it takes more energy to turn and comes last.",
    },
    {
      title: "Turning on an axle",
      settings: { motion: "axle", added_mass: "0" },
      say:
        "Now a force pushes the rim for 2 s. Torque is force times distance from the axle, and it only " +
        "counts fully at a right angle: τ = {F}{r} sin {θ}.",
      ask: "Push at a slant instead: set {θ} to 30.",
      change: "force_angle",
      to: "30",
      reply: (r) =>
        `sin 30° is ½, so the torque halves, and so does the final speed: ${num(r.result.axle!.angular_speed)} rad/s.`,
    },
    {
      title: "What stays the same",
      settings: { motion: "axle" },
      say:
        "After the push 1 kg of clay falls onto the rim. The body is now harder to turn, and it slows " +
        "down. But I × ω, the angular momentum, is the same as before.",
      ask: "Push twice as long. Set {Δt} to 4.",
      change: "push_time",
      to: "4",
      reply: (r) =>
        `Twice the push gives twice the angular momentum, ${num(r.result.axle!.angular_momentum)} kg m²/s. ` +
        "Skaters use this: arms in means a smaller I, so they spin faster.",
    },
  ],
};

export const relativity: Plan<"physics.foundations.relativity"> = {
  offer: "See why fast clocks run slow, in 4 short steps.",
  steps: [
    {
      title: "Clocks disagree",
      settings: { speed: "0.1" },
      say:
        "Everyone measures the same speed for light, even someone who chases it. That only works if " +
        "they disagree about time. At a tenth of the speed of light the clocks still almost agree.",
      ask: "Go faster: set {v} to 0.8.",
      change: "speed",
      to: "0.8",
      reply: (r) =>
        `Now Earth’s clocks count ${num(r.result.time_outside)} years and the ship’s only ` +
        `${num(r.result.time_inside)}. The ship’s clock isn’t broken. Less time passes on board.`,
    },
    {
      title: "The way shrinks",
      settings: {},
      say:
        "For the crew, the star comes towards them at 0.8c and arrives after 6 years. So for them the " +
        "way is only 0.8 × 6 = 4.8 light years. Lengths that move are shorter by the same factor γ.",
      ask: "Choose a star twice as far away. Set {L₀} to 16.",
      change: "distance",
      to: "16",
      reply: (r) =>
        `Everything doubles: ${num(r.result.time_inside)} years and ${num(r.result.distance_inside)} light ` +
        "years on board. γ depends only on the speed.",
    },
    {
      title: "Muons prove it",
      settings: { journey: "muon", speed: "0.9" },
      say:
        "Muons form 10 km up. Half of them decay every 1.5 µs, so without relativity almost none would " +
        "reach the ground. At 0.9c even relativity saves only very few.",
      ask: "Real ones are faster: set {v} to 0.995.",
      change: "speed",
      to: "0.995",
      reply: (r) =>
        `Now ${num(100 * r.result.survive!)}% arrive. Detectors do find far more muons than there would be without relativity. We say ` +
        "their clocks run slow. They would say that the air is only 1 km thick.",
    },
    {
      title: "Close to light",
      settings: { speed: "0.9" },
      say:
        "Look at the second graph. The Lorentz factor stays near 1 for a long time and then shoots up. " +
        "At 0.9c it is 2.3.",
      ask: "Add another 0.09: set {v} to 0.99.",
      change: "speed",
      to: "0.99",
      reply: (r) =>
        `γ jumps to ${num(r.result.gamma)}, and only ${num(r.result.time_inside)} years pass on board. ` +
        "At the speed of light it would be infinite, so nothing with mass gets there.",
    },
  ],
};

export const thermodynamics: Plan<"physics.foundations.thermodynamics"> = {
  offer: "See what heat can and can’t do, in 4 short steps.",
  steps: [
    {
      title: "Heat has two jobs",
      settings: {},
      say:
        "Heat goes into the gas. Part of it lifts the piston, that is work. The rest makes the gas " +
        "hotter. Nothing gets lost: Q = ΔU + W, the first law of thermodynamics.",
      ask: "Let the gas expand to three times its volume: set {V₂} to 3.",
      change: "expansion",
      to: "3",
      reply: (r) =>
        `Both parts double, and the work is still ${num(100 * r.result.efficiency!)}% of the heat. The ` +
        "green area under the curve is that work.",
    },
    {
      title: "Without any heat",
      settings: { process: "adiabatic" },
      say:
        "Now the cylinder is wrapped up so well that no heat gets in. The gas still pushes the piston, " +
        "but it has to pay with its own internal energy. So it cools.",
      ask: "Squeeze it instead: set {V₂} to 0.2.",
      change: "expansion",
      to: "0.2",
      reply: (r) =>
        `Your work stays in the gas and heats it to ${num(r.result.states.at(-1)!.temperature)} K. A diesel ` +
        "engine lights its fuel this way, without a spark.",
    },
    {
      title: "Why it never goes back",
      settings: { process: "free" },
      say:
        "The gas rushes into an empty space. No heat, no work, the same temperature. And yet it never " +
        "goes back by itself: there are far more ways to be spread out than to be in one half.",
      ask: "Give it more room: set {V₂} to 4.",
      change: "expansion",
      to: "4",
      reply: (r) =>
        `The entropy grows by ${num(r.result.entropy)} J/K, twice as much. It counts those ways. In an ` +
        "isolated system it never falls: the second law.",
    },
    {
      title: "The best engine",
      settings: { process: "carnot", temperature: "600", cold: "300" },
      say:
        "An engine must bring its gas back to the start, and that means giving some heat away to a cold " +
        "place. Carnot’s engine wastes the least possible: here half of the heat becomes work.",
      ask: "Make the hot side hotter: set {T₁} to 1200.",
      change: "temperature",
      to: "1200",
      reply: (r) =>
        `Now it is ${num(100 * r.result.efficiency!)}%. Only the two temperatures count, in kelvin. That is ` +
        "why power stations make their steam as hot as the steel can take.",
    },
  ],
};

export const induction: Plan<"physics.foundations.induction"> = {
  offer: "See how motion becomes a voltage, in 4 short steps.",
  steps: [
    {
      title: "Something has to change",
      settings: { speed: "0" },
      say:
        "A magnetic field passes through this circuit, but nothing happens. A field alone makes no " +
        "current. The flux, the amount of field through the loop, has to change.",
      ask: "Move the rod: set {v} to 3.",
      change: "speed",
      to: "3",
      reply: (r) =>
        "The loop gets larger, so the flux grows, and a voltage of " +
        `${num(Math.abs(r.result.emf))} V appears. It is there only while the rod moves.`,
    },
    {
      title: "It fights back",
      settings: {},
      say:
        "The new current always acts against the change in flux that makes it. This is Lenz’s law. " +
        "Here the flux grows because the rod moves, so the force on the rod points against the motion.",
      ask: "Pull twice as fast: set {v} to 6.",
      change: "speed",
      to: "6",
      reply: (r) =>
        `The force doubles to ${num(Math.abs(r.result.force!))} N and the power grows four times. You pay ` +
        "for every joule of electricity by pulling.",
    },
    {
      title: "Switch the field off",
      settings: { setup: "change" },
      say:
        "Here nothing moves. A coil sits in a magnet’s field, which is switched off within 0.2 s. The flux disappears. " +
        "Each of the 50 turns gets a voltage. By Lenz’s law the current keeps the old field going.",
      ask: "Switch it off ten times as fast: set {Δt} to 0.02.",
      change: "change_time",
      to: "0.02",
      reply: (r) =>
        `The voltage is ten times as high, ${num(r.result.emf)} V. This is Faraday’s law: what counts is ` +
        "how fast the flux changes.",
    },
    {
      title: "A generator",
      settings: { setup: "coil" },
      say:
        "A turning coil changes its angle to the field all the time, so the voltage swings back and " +
        "forth: alternating current. It is 0 when the coil is square to the field and the flux is largest.",
      ask: "Turn it twice as fast: set {f} to 2.",
      change: "frequency",
      to: "2",
      reply: (r) =>
        `The swings come twice as often and are twice as high, ${num(r.result.emf)} V. Mains ` +
        "electricity swings 50 or 60 times a second.",
    },
  ],
};

export const quantum: Plan<"physics.foundations.quantum"> = {
  offer: "See light act like particles and electrons like waves, in 4 short steps.",
  steps: [
    {
      title: "Bright isn’t enough",
      settings: { wavelength: "650" },
      say:
        "Red light shines on sodium, and no electron comes out. If light were only a wave, it would just " +
        "have to shine long or brightly enough to shake one loose.",
      ask: "Try ten times as much light: set {P} to 10.",
      change: "power",
      to: "10",
      reply: (r) =>
        `Still nothing. Each photon brings only ${num(r.result.photoelectric!.photon_energy)} eV, and an ` +
        "electron takes in one at a time. It needs 2.3 eV to get out.",
    },
    {
      title: "The right colour",
      settings: {},
      say:
        "Violet light of 400 nm works at once, even when it is weak. Its photons bring 3.1 eV. The " +
        "electron pays 2.3 eV to get out and keeps the rest.",
      ask: "Use ultraviolet light: set {λ} to 200.",
      change: "wavelength",
      to: "200",
      reply: (r) =>
        "Half the wavelength means twice the energy in each photon. Now the fastest electrons keep " +
        `${num(r.result.photoelectric!.max_energy!)} eV.`,
    },
    {
      title: "Light bounces",
      settings: { experiment: "compton", scattering: "45" },
      say:
        "An X-ray photon hits an electron like one ball hits another. The electron flies off with some " +
        "of the energy, so the photon’s wavelength grows.",
      ask: "Let it bounce straight back: set {θ} to 180.",
      change: "scattering",
      to: "180",
      reply: (r) =>
        `Now it grows by ${num(r.result.compton!.shift)} pm, the most there is. Only something with ` +
        "momentum can do this. So light has momentum, though it has no mass.",
    },
    {
      title: "Electrons are waves too",
      settings: { experiment: "electrons" },
      say:
        "Electrons hit rows of atoms, and many of them leave at one angle, 51°. Balls would never do " +
        "that. Waves do, when those from all the rows arrive in step.",
      ask: "Make them faster: set {V} to 216, four times as much.",
      change: "voltage",
      to: "216",
      reply: (r) =>
        "Four times the energy is twice the momentum, and λ = h ÷ p gives half the wavelength, " +
        `${num(r.result.electrons!.wavelength)} nm. The angle shrinks to ${num(r.result.electrons!.angle!)}°.`,
    },
  ],
};
