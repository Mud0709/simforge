import type { QuadraticDragParameters, WindQuadraticDragParameters } from "@/lib/api/client";
import { GRAVITIES, type NumericFieldSpec, spec } from "@/lib/fields";

/** The quadratic-drag form's physical fields, with bounds and defaults from the contract. */
export const QUADRATIC_PARAMETER_FIELDS = [
  spec("QuadraticDragParameters", "initial_speed", "Initial speed", "m/s"),
  spec("QuadraticDragParameters", "launch_angle_deg", "Launch angle", "°"),
  spec("QuadraticDragParameters", "launch_height", "Launch height", "m", {
    slider: { min: 0, max: 50, step: 0.5 },
  }),
  spec("QuadraticDragParameters", "mass", "Mass", "kg"),
  spec("QuadraticDragParameters", "drag_constant", "Drag constant c", "kg/m"),
  spec("QuadraticDragParameters", "gravity", "Gravity g", "m/s²", {
    slider: { min: 0.5, max: 25, step: 0.1 },
    choices: GRAVITIES,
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
