import openapi from "@/lib/api/openapi.json" with { type: "json" };
import type { OscillatorParameters } from "@/lib/api/client";
import { type NumericFieldSpec, spec } from "@/lib/fields";

/** The oscillator form's physical fields, with bounds and defaults from the contract. */
export const OSCILLATOR_PARAMETER_FIELDS = [
  spec("OscillatorParameters", "mass", "Mass", "kg", {
    letter: "m",
    plain: "How heavy the block on the spring is.",
  }),
  spec("OscillatorParameters", "spring_constant", "Spring constant", "N/m", {
    letter: "k",
    plain: "How stiff the spring is: the force it takes to stretch it by 1 m.",
  }),
  spec("OscillatorParameters", "damping_coefficient", "Damping coefficient", "kg/s", {
    letter: "b",
    plain: "How much friction there is. 0 means it swings for ever.",
  }),
  spec("OscillatorParameters", "drive_amplitude", "Drive amplitude", "N", {
    slider: { min: 0, max: 5, step: 0.1 },
    letter: "F",
    plain: "How hard you push it back and forth. 0 means you leave it alone.",
  }),
  spec("OscillatorParameters", "drive_angular_frequency", "Drive angular frequency", "rad/s", {
    letter: "ω",
    plain: "How quickly you push back and forth. 6.28 rad/s is once a second.",
  }),
  spec("OscillatorParameters", "initial_displacement", "Initial displacement", "m", {
    letter: "x₀",
    plain: "How far you pull it before letting go.",
  }),
  spec("OscillatorParameters", "initial_velocity", "Initial velocity", "m/s", {
    slider: { min: -5, max: 5, step: 0.1 },
    letter: "v₀",
    plain: "How fast it is moving when you let go.",
  }),
  spec("OscillatorParameters", "duration", "Duration", "s", {
    letter: "t",
    plain: "How long to watch.",
  }),
] as const satisfies readonly NumericFieldSpec[];

type ParameterName = keyof OscillatorParameters & string;

/** The request's parameters from the form's text values, field by field (checked by tsc). */
export function toOscillatorParameters(
  values: Record<string, string>,
): Required<OscillatorParameters> {
  const num = (name: ParameterName) => Number(values[name]);
  return {
    mass: num("mass"),
    spring_constant: num("spring_constant"),
    damping_coefficient: num("damping_coefficient"),
    drive_amplitude: num("drive_amplitude"),
    drive_angular_frequency: num("drive_angular_frequency"),
    initial_displacement: num("initial_displacement"),
    initial_velocity: num("initial_velocity"),
    duration: num("duration"),
  };
}

/**
 * The three presets, as the text each field takes (m = 1 kg, k = 25 N/m, so w0 = 5 rad/s).
 * Damped is the contract's defaults; Simple removes the damping; Driven drives at w0.
 */
export const PRESETS: Record<"Simple" | "Damped" | "Driven", Record<string, string>> = {
  Simple: {
    damping_coefficient: "0",
    drive_amplitude: "0",
    initial_displacement: "0.1",
    initial_velocity: "0",
  },
  Damped: {
    damping_coefficient: "0.5",
    drive_amplitude: "0",
    initial_displacement: "0.1",
    initial_velocity: "0",
  },
  Driven: {
    damping_coefficient: "0.5",
    drive_amplitude: "1",
    drive_angular_frequency: "5",
    initial_displacement: "0",
    initial_velocity: "0",
  },
};

/** The resonance sweep page's own fields (roadmap 2.5). */
export const RESONANCE_SWEEP_FIELDS = [
  spec("ResonanceSweepParameters", "mass", "Mass", "kg", {
    letter: "m",
    plain: "How heavy the block on the spring is.",
  }),
  spec("ResonanceSweepParameters", "spring_constant", "Spring constant", "N/m", {
    letter: "k",
    plain: "How stiff the spring is: the force it takes to stretch it by 1 m.",
  }),
  spec("ResonanceSweepParameters", "damping_coefficient", "Damping coefficient", "kg/s", {
    letter: "b",
    plain: "How much friction there is. 0 means it swings for ever.",
  }),
  spec("ResonanceSweepParameters", "drive_amplitude", "Drive amplitude", "N", {
    letter: "F",
    plain: "How hard you push it back and forth. 0 means you leave it alone.",
  }),
  spec("ResonanceSweepParameters", "omega_min", "Lowest drive frequency", "rad/s", {
    plain: "The slowest pushing to try.",
  }),
  spec("ResonanceSweepParameters", "omega_max", "Highest drive frequency", "rad/s", {
    plain: "The quickest pushing to try.",
  }),
  spec("ResonanceSweepRequest", "n_frequencies", "Number of frequencies", "", {
    plain: "How many rates to try between the two.",
  }),
  spec("ResonanceSweepParameters", "settle_tolerance", "Settle tolerance", ""),
  spec("SolverSettings", "rtol", "Relative tolerance", ""),
  spec("SolverSettings", "atol", "Absolute tolerance", ""),
] as const satisfies readonly NumericFieldSpec[];

/** The server refuses Radau here: an underdamped run is not stiff. */
export const RESONANCE_SWEEP_METHODS = ["DOP853", "RK45"] as const;

/** Points in each swing, so that a graph of them looks like a swing and not like a slow drift. */
const PER_SWING = 20;

/**
 * How many points to ask for: the contract's own number while that gives every swing (or push)
 * enough of them, and more for a long or fast run, up to the contract's limit.
 */
export function pointsFor(p: OscillatorParameters): { n_samples?: number } {
  const { default: usual, maximum } = openapi.components.schemas.OscillatorRequest.properties
    .n_samples as { default: number; maximum: number };
  const own = Math.sqrt(p.spring_constant! / p.mass!);
  const fastest = p.drive_amplitude! > 0 ? Math.max(own, p.drive_angular_frequency!) : own;
  const wanted = Math.ceil((PER_SWING * p.duration! * fastest) / (2 * Math.PI)) + 1;
  return wanted > usual ? { n_samples: Math.min(wanted, maximum) } : {};
}
