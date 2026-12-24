import type { QuadraticDragParameters, WindQuadraticDragParameters } from "@/lib/api/client";
import { GRAVITIES, type NumericFieldSpec, spec } from "@/lib/fields";

/** The quadratic-drag form's physical fields, with bounds and defaults from the contract. */
export const QUADRATIC_PARAMETER_FIELDS = [
  spec("QuadraticDragParameters", "initial_speed", "Initial speed", "m/s", {
    letter: "v₀",
    plain: "How fast you throw it.",
  }),
  spec("QuadraticDragParameters", "launch_angle_deg", "Launch angle", "°", {
    letter: "θ",
    plain: "How steeply you throw it. 0° is level, 90° is straight up.",
  }),
  spec("QuadraticDragParameters", "launch_height", "Launch height", "m", {
    slider: { min: 0, max: 50, step: 0.5 },
    letter: "h",
    plain: "How far above the ground it starts.",
  }),
  spec("QuadraticDragParameters", "mass", "Mass", "kg", {
    letter: "m",
    plain: "How heavy the ball is.",
  }),
  spec("QuadraticDragParameters", "drag_constant", "Drag constant c", "kg/m", {
    letter: "c",
    plain: "How much the air slows it. The push grows with the speed squared; 0 means no air.",
  }),
  spec("QuadraticDragParameters", "gravity", "Gravity g", "m/s²", {
    slider: { min: 0.5, max: 25, step: 0.1 },
    choices: GRAVITIES,
    letter: "g",
    plain: "How hard gravity pulls: every second of falling adds this much speed.",
  }),
] as const satisfies readonly NumericFieldSpec[];

/** The wind of a single flight; the angle sweep is for still air. */
export const QUADRATIC_WIND_FIELD = spec(
  "WindQuadraticDragParameters",
  "wind_speed",
  "Wind behind the ball",
  "m/s",
  { slider: { min: -30, max: 30, step: 1 } },
);

type ParameterName = keyof QuadraticDragParameters & string;

/** The request's parameters from the form's text values, field by field (checked by tsc). */
export function toQuadraticDragParameters(
  values: Record<string, string>,
): Required<QuadraticDragParameters> {
  const num = (name: ParameterName) => Number(values[name]);
  return {
    initial_speed: num("initial_speed"),
    launch_angle_deg: num("launch_angle_deg"),
    launch_height: num("launch_height"),
    mass: num("mass"),
    drag_constant: num("drag_constant"),
    gravity: num("gravity"),
  };
}

/** The same for a single flight, which can have a wind. */
export const toQuadraticFlightParameters = (
  values: Record<string, string>,
): Required<WindQuadraticDragParameters> => ({
  ...toQuadraticDragParameters(values),
  wind_speed: Number(values.wind_speed),
});
