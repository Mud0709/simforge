import type {
  ProjectileParameters,
  SolverSettings,
  WindProjectileParameters,
} from "@/lib/api/client";
import { GRAVITIES, type NumericFieldSpec, spec } from "@/lib/fields";

export const PARAMETER_FIELDS = [
  spec("ProjectileParameters", "initial_speed", "Initial speed", "m/s", {
    letter: "v₀",
    plain: "How fast you throw it.",
  }),
  spec("ProjectileParameters", "launch_angle_deg", "Launch angle", "°", {
    letter: "θ",
    plain: "How steeply you throw it. 0° is level, 90° is straight up.",
  }),
  spec("ProjectileParameters", "launch_height", "Launch height", "m", {
    slider: { min: 0, max: 50, step: 0.5 },
    letter: "h",
    plain: "How far above the ground it starts.",
  }),
  spec("ProjectileParameters", "mass", "Mass", "kg", {
    letter: "m",
    plain: "How heavy the ball is.",
  }),
  spec("ProjectileParameters", "drag_coefficient", "Drag coefficient b", "kg/s", {
    letter: "b",
    plain: "How much the air slows it. The push grows in step with the speed; 0 means no air.",
  }),
  spec("ProjectileParameters", "gravity", "Gravity g", "m/s²", {
    slider: { min: 0.5, max: 25, step: 0.1 },
    choices: GRAVITIES,
    letter: "g",
    plain: "How hard gravity pulls: every second of falling adds this much speed.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** The wind of a single flight; the studies that share the fields above are for still air. */
export const WIND_FIELD = spec(
  "WindProjectileParameters",
  "wind_speed",
  "Wind behind the ball",
  "m/s",
  { slider: { min: -30, max: 30, step: 1 } },
);

export const SOLVER_FIELDS = [
  spec("SolverSettings", "rtol", "Relative tolerance", ""),
  spec("SolverSettings", "atol", "Absolute tolerance", ""),
] as const satisfies readonly NumericFieldSpec[];

export const SOLVER_METHODS: SolverSettings["method"][] = ["DOP853", "RK45", "Radau"];

export type ParameterName = keyof ProjectileParameters & string;

/**
 * The request's parameters from the form's text values, written out field by field so tsc
 * checks every name against the generated contract.
 */
export function toProjectileParameters(values: Record<string, string>): ProjectileParameters {
  const num = (name: ParameterName) => Number(values[name]);
  return {
    initial_speed: num("initial_speed"),
    launch_angle_deg: num("launch_angle_deg"),
    launch_height: num("launch_height"),
    mass: num("mass"),
    drag_coefficient: num("drag_coefficient"),
    gravity: num("gravity"),
  };
}

/** The same for a single flight, which can have a wind. */
export const toFlightParameters = (values: Record<string, string>): WindProjectileParameters => ({
  ...toProjectileParameters(values),
  wind_speed: Number(values.wind_speed),
});
