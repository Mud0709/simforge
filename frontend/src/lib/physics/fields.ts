import type { NumericFieldSpec } from "@/lib/fields";
import { spec } from "@/lib/fields";

/** The forms of the pendulum, π, charged-particle, drag-comparison and three-star pages. */
export const PENDULUM_FIELDS = [
  spec("PendulumRequest", "theta0_deg", "Release angle", "°", {
    slider: { min: 1, max: 179, step: 1 },
    letter: "θ",
    plain: "How far to the side you hold the bob before letting go. 180° is straight up.",
  }),
  spec("PendulumRequest", "length", "Rod length", "m", {
    slider: { min: 0.1, max: 5, step: 0.1 },
    letter: "L",
    plain: "From the pivot to the bob.",
  }),
  spec("PendulumRequest", "g", "Gravity g", "N/kg", {
    slider: { min: 1, max: 25, step: 0.1 },
    letter: "g",
    plain: "How strongly gravity pulls. 9.81 on Earth, 1.6 on the Moon.",
  }),
  spec("PendulumRequest", "mass", "Mass of the bob", "kg", {
    slider: { min: 0.1, max: 5, step: 0.1 },
    letter: "m",
    plain: "How heavy it is.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const PI_FIELDS = [
  spec("PiRequest", "digits", "Digits of π to look for", "", {
    slider: { min: 1, max: 5, step: 1 },
    letter: "n",
    plain:
      "How many digits of π the count should give. Each extra digit makes the big block 100 times heavier.",
  }),
  spec("PiRequest", "speed", "Speed of the big block", "m/s", {
    slider: { min: 0.5, max: 10, step: 0.5 },
    letter: "v",
    plain: "How fast the big block comes in.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const CHARGED_FIELDS = [
  spec("ChargedRequest", "charge", "Charge", "e", {
    slider: { min: -5, max: 5, step: 1 },
    letter: "q",
    plain: "How much electric charge it carries: +1 for a proton, −1 for an electron.",
  }),
  spec("ChargedRequest", "mass", "Mass", "u", {
    slider: { min: 1, max: 40, step: 1 },
    letter: "m",
    plain: "How heavy it is.",
  }),
  spec("ChargedRequest", "speed", "Speed", "m/s", {
    slider: { min: 1e5, max: 1e7, step: 1e5 },
    letter: "v",
    plain: "How fast it flies in. 1e6 means 1,000,000.",
  }),
  spec("ChargedRequest", "field", "Magnetic field", "T", {
    slider: { min: -3, max: 3, step: 0.1 },
    letter: "B",
    plain: "How strong the magnet is. A minus sign turns it round.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const COMPARISON_FIELDS = [
  spec("DragComparisonRequest", "initial_speed", "Launch speed", "m/s", {
    slider: { min: 5, max: 100, step: 1 },
    letter: "v",
    plain: "How fast you throw it.",
  }),
  spec("DragComparisonRequest", "launch_angle_deg", "Launch angle", "°", {
    slider: { min: 5, max: 85, step: 1 },
    letter: "θ",
    plain: "How steeply you throw it. 90° is straight up.",
  }),
  spec("DragComparisonRequest", "launch_height", "Launch height", "m", {
    slider: { min: 0, max: 100, step: 1 },
    letter: "h",
    plain: "How far above the ground it starts.",
  }),
  spec("DragComparisonRequest", "drag_share", "Drag at launch", "× the weight", {
    slider: { min: 0.05, max: 5, step: 0.05 },
    plain:
      "The push of the air at the start, compared with the ball's weight. 1 means they are equal.",
  }),
  spec("DragComparisonRequest", "gravity", "Gravity g", "m/s²", {
    slider: { min: 1, max: 25, step: 0.1 },
    letter: "g",
    plain: "How hard gravity pulls: every second of falling adds this much speed.",
  }),
] as const satisfies readonly NumericFieldSpec[];

export const FIGURE_EIGHT_FIELDS = [
  spec("FigureEightRequest", "star_mass", "Mass of each star", "× the Sun", {
    slider: { min: 0.1, max: 10, step: 0.1 },
    letter: "M",
    plain: "How heavy each star is, compared with the Sun.",
  }),
  spec("FigureEightRequest", "size", "Size of the eight", "au", {
    slider: { min: 0.5, max: 10, step: 0.5 },
    letter: "a",
    plain: "How big the path is. 1 au is the distance from the Earth to the Sun.",
  }),
  spec("FigureEightRequest", "nudge", "Star 1 starts too far out by", "%", {
    slider: { min: -20, max: 20, step: 0.5 },
    plain: "0 starts star 1 exactly on the eight.",
  }),
  spec("FigureEightRequest", "mass_ratio", "Star 1's mass", "× the others'", {
    slider: { min: 0.5, max: 2, step: 0.05 },
    plain: "1 makes all three stars equal.",
  }),
  spec("FigureEightRequest", "loops", "Loops to follow", "", {
    slider: { min: 1, max: 20, step: 1 },
    plain: "How many times round to follow them.",
  }),
] as const satisfies readonly NumericFieldSpec[];
