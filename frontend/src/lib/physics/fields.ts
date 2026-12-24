import type { NumericFieldSpec } from "@/lib/fields";
import { spec } from "@/lib/fields";

/** The forms of the pendulum, π, charged-particle, drag-comparison and three-star pages. */
export const PENDULUM_FIELDS = [
  spec("PendulumRequest", "theta0_deg", "Release angle", "°", {
    slider: { min: 1, max: 179, step: 1 },
  }),
  spec("PendulumRequest", "length", "Rod length", "m", {
    slider: { min: 0.1, max: 5, step: 0.1 },
  }),
  spec("PendulumRequest", "g", "Gravity g", "N/kg", { slider: { min: 1, max: 25, step: 0.1 } }),
  spec("PendulumRequest", "mass", "Mass of the bob", "kg", {
    slider: { min: 0.1, max: 5, step: 0.1 },
  }),
] as const satisfies readonly NumericFieldSpec[];

export const PI_FIELDS = [
  spec("PiRequest", "digits", "Digits of π to look for", "", {
    slider: { min: 1, max: 5, step: 1 },
  }),
  spec("PiRequest", "speed", "Speed of the big block", "m/s", {
    slider: { min: 0.5, max: 10, step: 0.5 },
  }),
] as const satisfies readonly NumericFieldSpec[];

export const CHARGED_FIELDS = [
  spec("ChargedRequest", "charge", "Charge", "e", { slider: { min: -5, max: 5, step: 1 } }),
  spec("ChargedRequest", "mass", "Mass", "u", { slider: { min: 1, max: 40, step: 1 } }),
  spec("ChargedRequest", "speed", "Speed", "m/s", {
    slider: { min: 1e5, max: 1e7, step: 1e5 },
  }),
  spec("ChargedRequest", "field", "Magnetic field", "T", {
    slider: { min: -3, max: 3, step: 0.1 },
  }),
] as const satisfies readonly NumericFieldSpec[];

export const COMPARISON_FIELDS = [
  spec("DragComparisonRequest", "initial_speed", "Launch speed", "m/s", {
    slider: { min: 5, max: 100, step: 1 },
  }),
  spec("DragComparisonRequest", "launch_angle_deg", "Launch angle", "°", {
    slider: { min: 5, max: 85, step: 1 },
  }),
  spec("DragComparisonRequest", "launch_height", "Launch height", "m", {
    slider: { min: 0, max: 100, step: 1 },
  }),
  spec("DragComparisonRequest", "drag_share", "Drag at launch", "× the weight", {
    slider: { min: 0.05, max: 5, step: 0.05 },
  }),
  spec("DragComparisonRequest", "gravity", "Gravity g", "m/s²", {
    slider: { min: 1, max: 25, step: 0.1 },
  }),
] as const satisfies readonly NumericFieldSpec[];

export const FIGURE_EIGHT_FIELDS = [
  spec("FigureEightRequest", "star_mass", "Mass of each star", "× the Sun", {
    slider: { min: 0.1, max: 10, step: 0.1 },
  }),
  spec("FigureEightRequest", "size", "Size of the eight", "au", {
    slider: { min: 0.5, max: 10, step: 0.5 },
  }),
  spec("FigureEightRequest", "nudge", "Star 1 starts too far out by", "%", {
    slider: { min: -20, max: 20, step: 0.5 },
  }),
  spec("FigureEightRequest", "mass_ratio", "Star 1's mass", "× the others'", {
    slider: { min: 0.5, max: 2, step: 0.05 },
  }),
  spec("FigureEightRequest", "loops", "Loops to follow", "", {
    slider: { min: 1, max: 20, step: 1 },
  }),
] as const satisfies readonly NumericFieldSpec[];
