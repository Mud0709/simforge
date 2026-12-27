/**
 * The few numbers a page shows beside its graph, and the one sentence that says what the last
 * change did. Values are read from the response as computed and rounded only for display; the
 * full-precision table, with how each number was obtained, is one click below.
 */

import type { ModelResponse } from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import type { NumericFieldSpec } from "@/lib/fields";
import { formatSig } from "@/lib/format";
import { flight } from "@/lib/physics/air";
import { kitModule } from "@/lib/foundations/kit";
import { isKit } from "@/lib/foundations/kit/ids";
import { inputFields } from "@/lib/reference/compare";
import { DISTANCES, TIMES, inUnit, readable, unitFor } from "@/lib/units";
import { benchReadings } from "./benchReadings";

export interface Reading {
  label: string;
  /** What it measures, when the label changes from run to run ("Mean" and "New mean"). */
  id?: string;
  /** A number to round for display, or text shown as it is. */
  value: number | string | null | undefined;
  unit?: string;
  /** The value before a unit was picked for it, so runs shown in two units can be compared. */
  si?: number;
}

/** A setting as a sentence names it. */
export type ChangeField = Pick<NumericFieldSpec, "name" | "label" | "unit" | "units"> & {
  /** The setting's value in words, for a choice, a list or a switch; `r` is the run it is from. */
  say?: (value: unknown, r: ModelResponse) => string;
};

/** The first reading is the headline: the one the change sentence talks about. */
export interface Readings {
  items: Reading[];
  /** How these numbers were obtained, in a few words. */
  how: string;
  /** Settings that are about other numbers than the headline: the sentence talks about those. */
  about?: Record<string, string | readonly string[]>;
  /** Numbers only the sentence uses. */
  spoken?: Reading[];
}

const FORMULA = "From exact formulas";

/** The perfect eight turns by a billionth of a degree, which is rounding. */
export const noTinyTurn = (degrees: number) => (Math.abs(degrees) < 1e-6 ? 0 : degrees);

/** A gap that has closed is 0, not the 3 × 10⁻¹⁷ that rounding leaves of the first period's. */
const atRest = (gap: number, first: { impact_output_gap: number }) =>
  Math.abs(gap) < 1e-13 * Math.max(1, Math.abs(first.impact_output_gap)) ? 0 : gap;

const SWING_SIZE = "The size of each swing compared with the one before";
const DRIVEN = "The swing the drive keeps up";
const SURFACE = ["Field strength at the surface", "Escape speed from the surface"];
const NEW_ORBIT = ["Speed on the new orbit", "Energy to get there"];
const PULL = "Pull of gravity on the satellite";
const REVENUE = "What sellers take in at the new price";
const RICHER = "Quantity bought after the change in income";
const CLASSES = "The mean estimated from the classes";
const AT_PRICE = "The result at the price you chose to look at";

export const METHOD: Record<string, string> = {
  euler: "Euler",
  rk4: "RK4",
  verlet: "Verlet",
  symplectic_euler: "symplectic Euler",
  velocity_verlet: "Verlet",
};

/** An observed order of accuracy per method, with the one theory gives. */
const orders = (
  results: readonly { method: string; theoretical_order: number }[],
  fit: (i: number) => { order: number } | null,
): Readings => ({
  items: results.map((m, i) => ({
    label: `Order of ${METHOD[m.method] ?? m.method} (theory ${m.theoretical_order})`,
    value: fit(i)?.order ?? "no fit",
  })),
  how: "Measured: the slope of error against step size on the log graph",
});

export function readings(r: ModelResponse): Readings | null {
  if (isModelResponse(r, "physics.projectile")) {
    const a = r.analytical;
    return {
      items: [
        { label: "Range", value: a.range, unit: "m" },
        { label: "Time of flight", value: a.flight_time, unit: "s" },
        { label: "Maximum height", value: a.max_height, unit: "m" },
        { label: "Landing speed", value: a.impact_speed, unit: "m/s" },
      ],
      how: "From the exact solution",
    };
  }
  if (isModelResponse(r, "physics.projectile.quadratic_drag")) {
    const n = r.numerical;
    return {
      items: [
        { label: "Range", value: n.range, unit: "m" },
        { label: "Range with no air", value: r.vacuum.range, unit: "m" },
        { label: "Time of flight", value: n.flight_time, unit: "s" },
        { label: "Maximum height", value: n.max_height, unit: "m" },
      ],
      how: "From the numerical solver (no air: exact formula)",
    };
  }
  if (isModelResponse(r, "physics.oscillator")) {
    const d = r.derived;
    const steady = r.steady_state?.amplitude;
    return {
      items: [
        steady != null
          ? { label: "Steady amplitude", value: steady, unit: "m" }
          : { label: "Time for one swing", value: d.damped_period ?? "no swing", unit: "s" },
        { label: "Natural frequency ω₀", value: d.natural_angular_frequency, unit: "rad/s" },
        { label: "Damping ratio ζ", value: d.damping_ratio },
        { label: "Type of motion", value: d.regime.replaceAll("_", " ") },
      ],
      how: FORMULA,
      about: {
        drive_amplitude: DRIVEN,
        drive_angular_frequency: DRIVEN,
        ...(steady == null && { damping_coefficient: SWING_SIZE }),
      },
      spoken: [
        {
          label: DRIVEN,
          value:
            steady ??
            (r.parameters.drive_amplitude
              ? "no steady swing, because nothing damps it"
              : "none without a drive"),
          unit: "m",
        },
        ...(steady == null
          ? [
              {
                label: SWING_SIZE,
                value:
                  d.damped_period == null
                    ? "no swing"
                    : `${show(Math.exp(-d.damping_rate * d.damped_period) * 100)}%`,
              },
            ]
          : []),
      ],
    };
  }
  if (isModelResponse(r, "physics.pendulum")) {
    const p = r.pendulum;
    return {
      items: [
        { label: "Time for one swing", value: p.period, unit: "s" },
        { label: "By the small-swing formula", value: p.small_angle_period, unit: "s" },
        { label: "Fastest speed", value: p.max_speed, unit: "m/s" },
        { label: "Pull of the rod at the bottom", value: p.rod_force_bottom, unit: "N" },
      ],
      how: "From exact formulas, checked against a numerical solution",
    };
  }
  if (isModelResponse(r, "physics.charged_particle")) {
    const m = r.motion;
    return {
      items: [
        { label: "Radius of the circle", value: m.radius * 1e3, unit: "mm" },
        { label: "Time for one circle", value: m.period * 1e9, unit: "ns" },
        { label: "Magnetic force", value: m.force, unit: "N" },
        { label: "Way round", value: m.direction },
      ],
      how: "From exact formulas, checked against a numerical solution",
    };
  }
  if (isModelResponse(r, "physics.three_body.figure_eight")) {
    const m = r.motion;
    return {
      items: [
        { label: "Loops on the figure eight", value: m.loops_on_the_eight },
        { label: "Time for one loop", value: m.period, unit: "years" },
        {
          label: "Turn of the figure eight",
          value: m.turned == null ? "no whole loop" : noTinyTurn(m.turned),
          unit: "°",
        },
        { label: "Closest two stars came", value: m.closest, unit: "au" },
      ],
      how: "Step by step, checked with a more accurate solution",
      about: { star_mass: "Time for one loop", size: "Time for one loop" },
    };
  }
  if (isModelResponse(r, "physics.collisions.pi")) {
    return {
      items: [
        { label: "Number of collisions", value: r.collisions.toLocaleString("en") },
        { label: "Big block's mass ÷ small block's", value: r.mass_ratio.toLocaleString("en") },
        { label: "Last collision", value: r.last_collision, unit: "s" },
        { label: "Smallest gap left for the small block", value: r.closest, unit: "m" },
      ],
      how: "Counted one by one, from exact motion between collisions",
    };
  }
  if (isModelResponse(r, "physics.projectile.drag_comparison")) {
    const [none, linear, quadratic] = [
      flight(r, "none"),
      flight(r, "linear"),
      flight(r, "quadratic"),
    ];
    return {
      items: [
        {
          label: "Gap between the two landing places",
          value: Math.abs(quadratic.range - linear.range),
          unit: "m",
        },
        { label: "Range, drag grows with speed", value: linear.range, unit: "m" },
        { label: "Range, drag grows with speed squared", value: quadratic.range, unit: "m" },
        { label: "Range with no air", value: none.range, unit: "m" },
      ],
      how: "Exact formula for no air and linear drag, numerical solver for squared drag",
    };
  }
  if (isModelResponse(r, "physics.orbits.two_body")) {
    const e = r.elements;
    return {
      items: [
        { label: "Period", ...readable(TIMES, e.period) },
        { label: "Eccentricity", value: e.e },
        { label: "Closest distance", ...readable(DISTANCES, e.periapsis) },
        { label: "Farthest distance", ...readable(DISTANCES, e.apoapsis) },
      ],
      how: FORMULA,
    };
  }
  if (isModelResponse(r, "physics.collisions.line")) {
    return {
      items: [
        { label: "Kinetic energy after", value: r.ke_end, unit: "J" },
        { label: "Kinetic energy before", value: r.ke0, unit: "J" },
        { label: "Momentum after", value: r.p_end, unit: "kg m/s" },
        { label: "Collisions", value: r.events_total },
      ],
      how: "From exact straight-line motion between collisions",
    };
  }
  if (isModelResponse(r, "physics.collisions.discs")) {
    return {
      items: [
        { label: "Kinetic energy after", value: r.ke_end, unit: "J" },
        { label: "Kinetic energy before", value: r.ke0, unit: "J" },
        { label: "Collisions", value: r.events_total },
        { label: "Of these, at the walls", value: r.wall_events },
      ],
      how: "From exact straight-line motion between collisions",
    };
  }
  if (isModelResponse(r, "physics.kinetic.gas")) {
    // The speed with the average kinetic energy: ½ (total mass) v² is the total energy.
    const mass = r.species_results.reduce((sum, s) => sum + s.count * s.mass, 0);
    return {
      items: [
        { label: "Pressure ÷ ideal gas pressure (Z)", value: r.z ?? "not settled yet" },
        { label: "Temperature", value: r.temperature_measured, unit: "K" },
        { label: "Typical speed (rms)", value: Math.sqrt((2 * r.ke_end) / mass), unit: "m/s" },
        { label: "Collisions between discs", value: r.pair_events },
      ],
      how: "Measured in the simulation (Z is a time average)",
      about: { temperature: "Typical speed (rms)" },
    };
  }
  if (isModelResponse(r, "physics.projectile.integrators"))
    return orders(r.results, (i) => r.results[i]?.position_fit ?? null);
  if (isModelResponse(r, "physics.oscillator.integrators"))
    return orders(r.results, (i) => r.results[i]?.fit ?? null);
  if (isModelResponse(r, "physics.orbits.integrators")) {
    const steps = Math.max(...r.runs.map((x) => x.steps_per_orbit));
    return {
      items: r.runs
        .filter((x) => x.steps_per_orbit === steps)
        .map((x) => ({
          label: `Energy error, ${METHOD[x.method] ?? x.method}`,
          value: x.max_abs_energy_error,
        })),
      how: `Measured: the largest fraction the energy was wrong by, at ${steps} steps per orbit`,
    };
  }
  if (isModelResponse(r, "quant.dataset_profile"))
    return {
      items: [
        { label: "Rows", value: String(r.n_rows) },
        { label: "Columns", value: String(r.n_columns) },
        { label: "Missing cells", value: String(r.missing_cells) },
        { label: "Repeated rows", value: String(r.duplicates.duplicate_rows) },
      ],
      how: "Counted from the file",
    };
  if (isModelResponse(r, "quant.foundations.descriptive")) {
    if (r.scale !== 1 || r.shift !== 0)
      return {
        items: [
          { id: "Mean", label: "New mean", value: r.transformed.mean },
          { id: "Median", label: "New median", value: r.transformed.median },
          {
            id: "Standard deviation σ",
            label: "New standard deviation σ",
            value: r.transformed.standard_deviation,
          },
          {
            id: "Interquartile range",
            label: "New interquartile range",
            value: r.transformed.iqr,
          },
        ],
        how: "Calculated from the new values ax + b, with the IB rules for quartiles and σ",
      };
    return {
      items: [
        { label: "Mean", value: r.mean },
        { label: "Median", value: r.median },
        { label: "Standard deviation σ", value: r.ib.standard_deviation },
        { label: "Interquartile range", value: r.ib.iqr },
      ],
      how: "Calculated from your values, with the IB rules for quartiles and σ",
      about: { class_width: CLASSES },
      spoken: [{ label: CLASSES, value: r.grouped?.estimated_mean }],
    };
  }
  if (isModelResponse(r, "economy.solow")) {
    return {
      items: [
        { label: "Long-run consumption", value: r.scenario_steady_state.consumption },
        {
          label: "Long-run consumption with the old rate",
          value: r.baseline_steady_state.consumption,
        },
        { label: "Long-run capital", value: r.scenario_steady_state.capital },
        { label: "Half-life of the gap", value: r.convergence.half_life_years, unit: "years" },
      ],
      how: "From formulas (the half-life is an approximation near the steady state)",
    };
  }
  if (isModelResponse(r, "economy.nk3.monte_carlo")) {
    const b = r.series.output_gap;
    const width = b && b.exact_upper_90.at(-1)! - b.exact_lower_90.at(-1)!;
    return {
      items: [{ label: "Width of the 9-in-10 band for output", value: width }],
      how: "From the exact formula for the band",
    };
  }
  if (isModelResponse(r, "economy.multiplier")) {
    const s = r.summary;
    return {
      items: [
        { label: "Multiplier", value: s.multiplier },
        { label: "Long-run change in output", value: s.long_run_deviation },
        { label: "Change in output at the end", value: s.final_deviation },
        { label: "Tax multiplier", value: s.tax_multiplier },
      ],
      how: "From formulas (the change at the end is step by step)",
    };
  }
  if (isModelResponse(r, "economy.ad_as")) {
    const s = r.summary;
    return {
      items: [
        { label: "Long-run change in price level", value: s.long_run_price_change },
        { label: "First-period output gap", value: s.impact_output_gap },
        { label: "Output gap at the end", value: atRest(s.final_output_gap, s) },
        { label: "Adjustment half-life", value: s.adjustment_half_life, unit: "periods" },
      ],
      how: "From formulas, in log points (the gap at the end is step by step)",
      // How steep SRAS is changes the first periods; prices end up in the same place.
      about: { kappa: "First-period output gap" },
    };
  }
  if (isModelResponse(r, "economy.nk3")) {
    const s = r.summary;
    return {
      items: [
        { label: "Output gap at the end", value: s.final_output_gap },
        { label: "Inflation gap at the end", value: s.final_inflation_gap },
        { label: "Real-rate gap at the end", value: s.final_rate_gap },
        { label: "Unemployment gap at the end", value: s.final_unemployment_gap },
      ],
      how: "Computed step by step",
    };
  }
  if (isModelResponse(r, "physics.foundations.kinematics")) {
    if (r.line) {
      const l = r.line;
      return {
        items: [
          { label: "Displacement", value: l.s_end, unit: "m" },
          { label: "Final velocity", value: l.v_end, unit: "m/s" },
          { label: "Distance travelled", value: l.distance, unit: "m" },
          { label: "Average velocity", value: l.average_velocity, unit: "m/s" },
        ],
        how: FORMULA,
      };
    }
    const p = r.projectile;
    if (!p) return null;
    if (p.drag_range != null)
      return {
        items: [
          { label: "Range", value: p.drag_range, unit: "m" },
          { label: "Time of flight", value: p.drag_time_of_flight, unit: "s" },
          { label: "Maximum height", value: p.drag_max_height, unit: "m" },
          { label: "Range with no air", value: p.range, unit: "m" },
        ],
        how: "From the main projectile page's solution, with air resistance (past the IB guide)",
      };
    return {
      items: [
        { label: "Range", value: p.range, unit: "m" },
        { label: "Time of flight", value: p.time_of_flight, unit: "s" },
        { label: "Maximum height", value: p.max_height, unit: "m" },
        { label: "Landing speed", value: p.impact_speed, unit: "m/s" },
      ],
      how: `${FORMULA}, with no air resistance`,
    };
  }
  if (isModelResponse(r, "physics.foundations.shm")) {
    const s = r.shm;
    return {
      items: [
        { label: "Period", value: s.period, unit: "s" },
        { label: "Frequency", value: s.frequency, unit: "Hz" },
        { label: "Largest speed", value: s.max_speed, unit: "m/s" },
        { label: "Largest acceleration", value: s.max_acceleration, unit: "m/s²" },
      ],
      how: r.setup.kind === "pendulum" ? "From formulas (small-angle approximation)" : FORMULA,
    };
  }
  if (isModelResponse(r, "physics.foundations.gravity")) {
    if (r.orbit) {
      const o = r.orbit;
      return {
        items: [
          { label: "Period", value: o.period / 3600, unit: "hours" },
          { label: "Orbital speed", value: o.speed, unit: "m/s" },
          { label: "Field strength at the orbit", value: o.g_orbit, unit: "N/kg" },
          { label: "Escape speed from here", value: o.escape_speed, unit: "m/s" },
        ],
        about: { radius: SURFACE, r_new: NEW_ORBIT, m: ["Period", PULL] },
        spoken: [
          { label: SURFACE[0]!, value: o.g_surface, unit: "N/kg" },
          { label: SURFACE[1]!, value: o.escape_speed_surface, unit: "m/s" },
          { label: NEW_ORBIT[0]!, value: o.speed_new, unit: "m/s" },
          { label: NEW_ORBIT[1]!, value: o.change_energy, unit: "J" },
          { label: PULL, value: o.force, unit: "N" },
        ],
        how: FORMULA,
      };
    }
    const l = r.line;
    if (!l) return null;
    return {
      items: [
        { label: "Null point, from body 1", value: l.null_point, unit: "m" },
        { label: "Field at body 1's surface", value: l.g_surface_1, unit: "N/kg" },
        { label: "Field at body 2's surface", value: l.g_surface_2, unit: "N/kg" },
        { label: "Potential at the null point", value: l.potential_at_null, unit: "J/kg" },
      ],
      how: FORMULA,
    };
  }
  if (isModelResponse(r, "physics.foundations.collisions")) {
    return {
      items: [
        { label: "Kinetic energy after", value: r.ke_after, unit: "J" },
        { label: "Kinetic energy before", value: r.ke_before, unit: "J" },
        { label: "Impulse", value: r.impulse_magnitude, unit: "N s" },
        { label: "Average force", value: r.pulse.average_force, unit: "N" },
      ],
      how: FORMULA,
      about: { contact_time: "Average force" },
    };
  }
  if (isModelResponse(r, "physics.foundations.decay")) {
    const d = r.decay;
    const est = (m: string) => d.estimates.find((e) => e.method === m)?.value;
    return {
      items: [
        { label: "Half-life read from run 1", value: est("first_run") ?? "none" },
        { label: "True half-life", value: r.parameters.half_life },
        { label: "Left after one half-life", value: d.mean_at_half_life },
        { label: "Expected then", value: d.expected_at_half_life },
      ],
      how: "Random sample (the expected number is a formula)",
    };
  }
  if (isModelResponse(r, "physics.foundations.uncertainty")) {
    const u = r.result;
    return {
      items: [
        { label: "Result", value: u.value },
        { label: "IB uncertainty ±", value: u.ib_absolute },
        { label: "True worst case ±", value: u.exact_deviation },
        { label: "Typical spread", value: u.mc_sd },
      ],
      how: "The IB rule is first order; the worst case is exact; the spread is a random sample",
    };
  }
  if (isModelResponse(r, "physics.foundations.graphing")) {
    const g = r.result;
    return {
      items: [
        { label: "Best-fit gradient", value: g.least_squares.gradient },
        { label: "Gradient uncertainty ±", value: g.gradient_uncertainty },
        { label: "Best-fit intercept", value: g.least_squares.intercept },
        { label: "Intercept uncertainty ±", value: g.intercept_uncertainty },
      ],
      how: "Least-squares line; the uncertainty is from the steepest and shallowest lines",
    };
  }
  if (isModelResponse(r, "economy.foundations.market")) {
    const { before: b, after: a, at_price: at } = r;
    return {
      about: {
        price_gap: AT_PRICE,
        price_change_pct: ["PED", REVENUE],
        income: "YED",
        income_effect: "YED",
        income_change_pct: ["YED", RICHER],
      },
      spoken: [
        { label: REVENUE, value: r.demand_elasticity?.revenue_after },
        { label: "YED", value: r.income_elasticity?.yed },
        { label: RICHER, value: r.income_elasticity?.quantity_after },
        {
          label: AT_PRICE,
          value:
            at.situation === "equilibrium"
              ? "no shortage or surplus"
              : `a ${at.situation} of ${show(Math.abs(at.excess_demand))} units`,
        },
      ],
      items: [
        { label: "New equilibrium price", value: a.equilibrium_price },
        { label: "Old equilibrium price", value: b.equilibrium_price },
        { label: "New quantity", value: a.equilibrium_quantity },
        { label: "Old quantity", value: b.equilibrium_quantity },
        ...(r.demand_elasticity ? [{ label: "PED", value: r.demand_elasticity.ped_ib }] : []),
        { label: "Consumer surplus", value: a.consumer_surplus },
        { label: "Producer surplus", value: a.producer_surplus },
      ],
      how: FORMULA,
    };
  }
  if (isModelResponse(r, "economy.foundations.intervention")) {
    const { before: b, after: a } = r;
    if (r.summary.kind === "minimum_wage")
      return {
        items: [
          { label: "Workers hired", value: a.quantity_traded },
          { label: "People without a job", value: Math.max(0, -a.excess_demand) },
          { label: "Free-market wage", value: b.consumer_price },
          { label: "Welfare lost", value: a.deadweight_loss },
        ],
        how: FORMULA,
      };
    return {
      items: [
        { label: "Price buyers pay", value: a.consumer_price },
        { label: "Free-market price", value: b.consumer_price },
        { label: "Quantity traded", value: a.quantity_traded },
        { label: "Welfare lost", value: a.deadweight_loss },
      ],
      about: { per_unit: ["Price buyers pay", "What sellers keep", "Money"] },
      spoken: [
        { label: "What sellers keep", value: a.producer_price },
        {
          id: "Money",
          label: a.government_balance < 0 ? "What the government spends" : "Tax collected",
          value: Math.abs(a.government_balance),
        },
      ],
      how: FORMULA,
    };
  }
  if (isModelResponse(r, "economy.foundations.inequality")) {
    return {
      items: [
        { label: "Gini after tax and transfer", value: r.gini_after },
        { label: "Gini before", value: r.gini_before },
        { label: "Tax revenue", value: r.tax_revenue },
        { label: "Transfer to each group", value: r.transfer_per_group },
      ],
      how: "From exact formulas for grouped data",
    };
  }
  if (isKit(r)) return kitModule(r).readings(r);
  return benchReadings(r);
}

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 1.47e11 as people write it: 1.47 × 10¹¹. */
const scientific = (v: number, sig: number) => {
  const [m, e] = v.toExponential(sig - 1).split("e") as [string, string];
  const power = [...String(Math.abs(Number(e)))].map((d) => RAISED[Number(d)]).join("");
  return `${m.replace("-", "−")} × 10${Number(e) < 0 ? "⁻" : ""}${power}`;
};

const show = (v: number, sig = 3) => {
  if (v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3)) return scientific(v, sig);
  // At least the whole-number digits: 246.9 reads "247", 12345 never reads "12300".
  const digits = Math.max(sig, Math.floor(Math.log10(Math.max(Math.abs(v), 1))) + 1);
  return formatSig(v, Math.min(digits, 6)).replace("-", "−");
};

/** An input as typed: every digit up to six, with no padding zeros. */
export const typed = (v: number) => {
  const plain = formatSig(v).replace("-", "−");
  return plain.includes("e")
    ? plain.replace(
        /e(−|-)?(\d+)/,
        (_, minus: string | undefined, d: string) =>
          ` × 10${minus ? "⁻" : ""}${[...d].map((x) => RAISED[Number(x)]).join("")}`,
      )
    : plain;
};

/** Units worth repeating after each number: symbols, not descriptions such as "of income". */
const symbol = (unit: string) => {
  if (unit === "°" || unit === "%") return unit;
  return /^(units|periods|years|[A-Za-z]{1,3}([/²³].*)?)$/.test(unit) ? ` ${unit}` : "";
};

/** Labels that are an instruction on the form, and the thing they set. */
const AS_NOUN: Record<string, string> = {
  "Shift demand by": "the demand shift",
  "Shift supply by": "the supply shift",
  "Examine a price above equilibrium by": "how far above equilibrium to look",
  "Drag b, 0 = off (beyond IB)": "drag b",
  "Run for": "how long it runs",
  From: "the smallest value counted",
  To: "the largest value counted",
  "Digits of π to look for": "the number of digits",
  "No tax up to": "the income with no tax",
};

/** A label inside a sentence: "launch angle", but "MPC c" and "Phillips slope κ" keep theirs. */
export const inSentence = (label: string) =>
  AS_NOUN[label] ??
  (/^([A-Z]{2}|[A-Z]\S*\d|Phillips|Okun|Gini|Sharpe)/.test(label) || !/^[A-Z][a-z]/.test(label)
    ? label
    : label.charAt(0).toLowerCase() + label.slice(1));

/** A reading rounded for display, with its unit. */
export function readingText({ value, unit }: Reading, sig = 3): string {
  if (value === null || value === undefined) return "none";
  if (typeof value === "string") return value;
  const number = show(value, sig);
  if (!unit) return number;
  if (/^[%°]/.test(unit)) return number + unit;
  const one = number === "1" && /^(periods|years|days|hours|units|points)$/.test(unit);
  return `${number} ${one ? unit.slice(0, -1) : unit}`;
}

/** Whether two readings of one quantity agree to the 6 figures the page can show. */
export const sameReading = (a: Reading, b: Reading) => readingText(a, 6) === readingText(b, 6);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The contract's own names for methods, as the pages write them. */
const NAMES: Record<string, string> = {
  euler: "Euler",
  rk4: "RK4",
  verlet: "Verlet",
  velocity_verlet: "velocity Verlet",
  symplectic_euler: "symplectic Euler",
  per_unit: "amount per unit",
  levied_on: "side that pays the tax",
};
const plain = (v: unknown) =>
  v === true ? "on" : v === false ? "off" : (NAMES[String(v)] ?? String(v).replaceAll("_", " "));

/** Lists of blocks, shocks or points count item by item, so two edits never pass for one. */
function leaves(value: unknown, path: string, out: Record<string, unknown>) {
  if (value !== null && typeof value === "object")
    for (const [k, v] of Object.entries(value)) leaves(v, `${path}.${k}`, out);
  else out[path] = value;
}

/** The settings that are one list: adding to the middle of it moves all the later items. */
const WHOLE =
  /(^|\.)(values|columns|predictors|robust|methods|lookback|fast|slow|window|entry|missing_markers)$/;

/** How many points the page asked for to draw the run: nobody set it, and it changes no answer. */
const DRAWN = /(^|\.)n_samples$/;

const inputs = (r: ModelResponse) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inputFields(r)))
    if (DRAWN.test(k)) continue;
    else if (WHOLE.test(k)) out[k] = v;
    else leaves(v, k, out);
  return out;
};

/** "went up from 34.1 m to 35.2 m", with more digits when three do not show the difference. */
function movement(before: Reading, now: Reading): string {
  const units = before.unit === now.unit;
  if (units && typeof now.value === "string" && before.value === now.value)
    return `is the same as before: ${now.value}`;
  if (units && before.value === now.value) return `stayed at ${readingText(now)}`;
  if (!units && before.si !== undefined && now.si !== undefined)
    return `went ${now.si > before.si ? "up" : "down"} from ${readingText(before)} to ${readingText(now)}`;
  if (!units || typeof before.value !== "number" || typeof now.value !== "number")
    return `went from ${readingText(before)} to ${readingText(now)}`;
  const way = now.value > before.value ? "up" : "down";
  for (let sig = 3; sig <= 6; sig++) {
    const [a, b] = [readingText(before, sig), readingText(now, sig)];
    if (a !== b) return `went ${way} from ${a} to ${b}`;
  }
  const text = readingText(now, 6);
  return differ(before.value, now.value) ? `stayed at ${text}, to 6 figures` : `stayed at ${text}`;
}

/** The inputs that differ between two runs of one model, or null when there is nothing to compare. */
export function changedInputs(
  previous: ModelResponse | null,
  current: ModelResponse,
): { key: string; from: unknown; to: unknown }[] | null {
  if (!previous || previous.model.id !== current.model.id) return null;
  const [was, is] = [inputs(previous), inputs(current)];
  return [...new Set([...Object.keys(was), ...Object.keys(is)])]
    .filter((k) => !same(was[k], is[k]))
    .map((key) => ({ key, from: was[key], to: is[key] }));
}

/** The headline's change; a throw's is said in the words of its page's question. */
function effectOf(r: ModelResponse, before: Reading, now: Reading): string {
  const [a, b] = [before.value, now.value];
  if (
    !isModelResponse(r, "physics.projectile") ||
    now.label !== "Range" ||
    typeof a !== "number" ||
    typeof b !== "number" ||
    a < 0 ||
    b < 0
  )
    return `${now.label} ${movement(before, now)}.`;
  // Under a micrometre is the rounding of the calculation, not a longer throw.
  if (Math.abs(b - a) < 1e-6) return `The throw went just as far: ${readingText(now)}.`;
  let sig = 3;
  while (sig < 6 && readingText(before, sig) === readingText(now, sig)) sig++;
  if (readingText(before, sig) === readingText(now, sig))
    return `The throw went just as far, to 6 figures: ${readingText(now, sig)}.`;
  const range = `${readingText(now, sig)} instead of ${readingText(before, sig)}`;
  return `The throw ${b > a ? "went further" : "didn't go as far"}: ${range}.`;
}

/** One option of a page's switch; `field` is the setting it belongs to, "kind" unless said. */
export interface Case {
  kind: string;
  label: string;
  field?: string;
}

/** What tells one reading from another, whatever its label says in this run. */
export const readingId = (r: Reading) => r.id ?? r.label;

/**
 * Pages whose every run has a before and an after of its own, such as a market before and after a
 * shift. There the change since the last run has to say so, or the two comparisons seem to clash.
 * A Monte Carlo run has none, and its reason compares the two runs itself.
 */
export const hasOwnBefore = (r: ModelResponse) =>
  /^(economy\.(?!nk3\.monte_carlo$)|quant\.foundations\.probability$)/.test(r.model.id);

const sinceLastRun = (r: ModelResponse, effect: string) =>
  hasOwnBefore(r) && !/ is the same as before|, to 6 figures/.test(effect)
    ? effect.replace(/\.$/, " since your last run.")
    : effect;

/**
 * What the run did to the number the changed setting is about, or to the headline. When that
 * stayed put, also the first number that did move, so a change that did something says so.
 */
function effects(previous: ModelResponse, current: ModelResponse, only: string | null): string {
  const [was, is] = [readings(previous), readings(current)];
  if (!was || !is) return "";
  const old = [...was.items, ...(was.spoken ?? [])];
  const pair = (now: Reading | undefined) => {
    const before = now && old.find((b) => readingId(b) === readingId(now));
    return now && before && { before, now };
  };
  const topics = [(only && is.about?.[only]) || readingId(is.items[0]!)].flat();
  const [main, ...more] = topics.map((t) =>
    pair([...is.items, ...(is.spoken ?? [])].find((i) => readingId(i) === t)),
  );
  if (!main) return "";
  const first = sinceLastRun(current, effectOf(current, main.before, main.now));
  if (topics.length > 1)
    return [first, ...more.map((p) => (p ? effectOf(current, p.before, p.now) : ""))]
      .join(" ")
      .trim();
  if (!only || main.before.value !== main.now.value) return first;
  const moved = is.items.map(pair).find((p) => p && differ(p.before.value, p.now.value));
  return moved ? `${first} ${effectOf(current, moved.before, moved.now)}` : first;
}

/** Different by more than the rounding of the calculation. */
const differ = (a: Reading["value"], b: Reading["value"]) =>
  typeof a === "number" && typeof b === "number"
    ? Math.abs(a - b) > 1e-9 * Math.max(Math.abs(a), Math.abs(b))
    : a !== b;

/**
 * Several edits to one shock are one change: "You changed the shock: its kind to lump-sum tax and
 * its size to −10." Null when anything else changed too, or only one of its numbers.
 */
function shockChange(
  changed: readonly { key: string; from: unknown; to: unknown }[],
  current: ModelResponse,
): string | null {
  const list = /(^|\.)shocks\.(\d+)\./;
  const at = changed.map((c) => list.exec(c.key)?.[2]);
  if (
    at[0] === undefined ||
    at.some((i) => i !== at[0]) ||
    changed.some((c) => c.from == null || c.to == null)
  )
    return null;
  if (changed.length === 1 && !changed[0]!.key.endsWith(".kind")) return null;
  const parts = changed.map(({ key, to }) => {
    const name = key.split(".").at(-1)!.replaceAll("_", " ");
    const value =
      typeof to === "number"
        ? typed(to)
        : String(to)
            .replace("cost_push", "cost-push")
            .replace("lump_sum", "lump-sum")
            .replaceAll("_", " ");
    return `its ${name} to ${value}`;
  });
  const several = "shocks" in current && Array.isArray(current.shocks) && current.shocks.length > 1;
  const which = several ? `shock ${Number(at[0]) + 1}` : "the shock";
  const all = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `You changed ${which}: ${all}.`;
}

/**
 * What changed since the last run and what it did to the headline number, for example "You
 * changed the launch angle from 45° to 60°. Range went down from 34.1 m to 28.5 m." Plain
 * arithmetic on the two responses; it claims a cause only when exactly one input moved.
 */
export function changeSentence(
  previous: ModelResponse | null,
  current: ModelResponse,
  fields: readonly ChangeField[],
  /** The preset this run came from, and the names of the page's cases. */
  { preset = null, cases = [] }: { preset?: string | null; cases?: readonly Case[] } = {},
): string | null {
  const now = readings(current)?.items[0];
  // Another file is not a changed setting, so a profile has nothing to say about cause.
  if (!now || current.model.id === "quant.dataset_profile") return null;
  const changed = changedInputs(previous, current);
  if (!previous || !changed) return "Now change one setting and run it again to see what it does.";
  if (changed.length === 0)
    return "Same settings as last time, so the same result. Change one to see what it does.";

  const only = changed.length === 1 ? changed[0]!.key.split(".").at(-1)! : null;
  if (changed.some((c) => c.key.startsWith("dataset.")))
    return "This run used different data, so its numbers can't be compared with the last run's.";
  const effect = effects(previous, current, only);
  // A recipe is stored as its hash and its number of steps.
  if (changed.every((c) => c.key.startsWith("recipe.")))
    return `You changed the cleaning steps. ${effect}`.trim();
  if (preset) {
    const loaded = `You loaded “${preset.charAt(0).toUpperCase()}${preset.slice(1)}”`;
    // With several settings changed it is another experiment, not a before and after.
    return only
      ? `${loaded}. ${effect}`.trim()
      : `${loaded}, a different experiment from the last one.`;
  }
  const optionOf = (c: { key: string; to: unknown }) => {
    const name = c.key.split(".").at(-1)!;
    return cases.find(
      (o) =>
        o.kind === c.to &&
        (o.field ? o.field === name : /^(kind|preset|sweep_parameter)$/.test(name)),
    );
  };
  const kind = changed.find(optionOf);
  const option = kind && optionOf(kind);
  if (option) {
    // Settings only one of the two cases has come and go with the case.
    // A sweep's range is set to suit the setting it sweeps, so it isn't a choice of its own.
    const comes = (key: string) =>
      kind.key.endsWith("sweep_parameter") && /(^|\.)(lower|upper)$/.test(key);
    const others = changed.some(
      (c) => c !== kind && c.from != null && c.to != null && !comes(c.key),
    );
    return `You switched to “${option.label}”${others ? ", and other settings changed too" : ""}. ${effect}`.trim();
  }

  // Tax bands are one choice with three numbers of its own, which come and go with it.
  if (changed.every((c) => /(^|\.)bands(\.|$)/.test(c.key))) {
    if (changed.every((c) => c.from == null)) return `You switched to tax bands. ${effect}`.trim();
    if (changed.every((c) => c.to == null))
      return `You switched to one tax rate for everyone. ${effect}`.trim();
  }

  const shock = shockChange(changed, current);
  if (shock) return `${shock} ${effect}`.trim();
  const named = changed.map((c) => fields.find((f) => f.name === c.key.split(".").at(-1))?.label);
  if (changed.length === 2 && named.every((l) => l !== undefined) && new Set(named).size === 2)
    return `You changed ${named.map((l) => inSentence(l!)).join(" and ")} together. ${effect}`.trim();
  if (changed.length > 1)
    return (
      `You changed ${changed.length} things at once, so it is hard to say which one mattered. ` +
      effect
    ).trim();
  const { key, from: a, to: b } = changed[0]!;
  const field = fields.find((f) => f.name === key.split(".").at(-1));
  if (field?.say) {
    const [was, is] = [field.say(a, previous), field.say(b, current)];
    return `You changed ${inSentence(field.label)} from ${was} to ${is}. ${effect}`.trim();
  }
  if (!field || typeof a !== "number" || typeof b !== "number") {
    if (key === "jam_rule")
      return `Jammed discs now ${b === "none" ? "keep bouncing" : "come to rest"}. ${effect}`.trim();
    const name = field ? inSentence(field.label) : plain(key.split(".").at(-1)!);
    if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every((v) => typeof v === "string")) {
      const [added, dropped] = [b.filter((v) => !a.includes(v)), a.filter((v) => !b.includes(v))];
      const says = [
        added.length > 0 && `added ${added.map(plain).join(", ")}`,
        dropped.length > 0 && `took out ${dropped.map(plain).join(", ")}`,
      ].filter(Boolean);
      return `You ${says.join(" and ") || "changed the order"} (${name}). ${effect}`.trim();
    }
    if (a == null || b == null || typeof a === "object" || typeof b === "object")
      return `You changed the ${name}. ${effect}`.trim();
    return `You changed the ${name} from ${plain(a)} to ${plain(b)}. ${effect}`.trim();
  }
  // Both in the unit the new value reads best in, so the two can be compared.
  const shown = field.units && unitFor(field.units, b || a);
  const unit = shown ? ` ${shown.label}` : symbol(field.unit);
  const [from, to] = shown ? [inUnit(a, shown), inUnit(b, shown)] : [a, b];
  const change = `from ${typed(from)}${unit} to ${typed(to)}${unit}`;
  return `You changed ${inSentence(field.label)} ${change}. ${effect}`.trim();
}
