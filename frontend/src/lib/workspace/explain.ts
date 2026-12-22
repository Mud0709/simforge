/**
 * The one or two sentences after a run that say what happened and why. Each is written from the
 * numbers of the runs on screen, and is left out when those numbers do not support it. A cause is
 * named only when exactly one setting changed.
 */

import type {
  ModelResponse,
  MonteCarloResponse,
  ProjectileResponse,
  SolowResponse,
} from "@/lib/api/client";
import { isModelResponse } from "@/lib/api/models";
import { changedInputs } from "./readings";
import { type Setting, type Throw, whyProjectile } from "./whyProjectile";

export function explain(previous: ModelResponse | null, current: ModelResponse): string | null {
  if (isModelResponse(current, "economy.solow")) return solowStory(current);
  const changed = changedInputs(previous, current);
  const only = changed?.length === 1 ? changed[0]! : null;
  if (isModelResponse(current, "economy.nk3.monte_carlo")) {
    if (!changed) return monteCarloStory(current);
    return only && previous && isModelResponse(previous, "economy.nk3.monte_carlo")
      ? whyMonteCarlo(previous, current, only)
      : null;
  }
  if (!only || !previous) return null;
  if (
    isModelResponse(current, "physics.projectile") &&
    isModelResponse(previous, "physics.projectile")
  ) {
    const setting = PROJECTILE[only.key];
    return setting ? whyProjectile(asThrow(previous), asThrow(current), setting) : null;
  }
  return null;
}

const PROJECTILE: Record<string, Setting> = {
  "parameters.initial_speed": "speed",
  "parameters.launch_angle_deg": "angle",
  "parameters.launch_height": "height",
  "parameters.mass": "mass",
  "parameters.drag_coefficient": "drag",
  "parameters.gravity": "gravity",
};

const asThrow = ({ parameters: p, analytical: a }: ProjectileResponse): Throw => ({
  speed: p.initial_speed!,
  angle: p.launch_angle_deg!,
  height: p.launch_height!,
  mass: p.mass!,
  drag: p.drag_coefficient!,
  gravity: p.gravity!,
  // cos 90° is not exactly 0 in the computer, which leaves a range of about 1e-15 m.
  range: p.launch_angle_deg === 90 ? 0 : a.range,
  time: a.flight_time,
  peak: a.max_height,
});

/** Consumption with the new saving rate against consumption had saving never changed. */
function solowStory(r: SolowResponse): string | null {
  const start = r.policy.policy_year ?? 0;
  const [s0, s1] = [r.baseline.savings_rate[0], r.policy.new_savings_rate];
  const gap = r.scenario.consumption.map((c, t) => c / r.baseline.consumption[t]! - 1);
  const last = gap.at(-1);
  if (s0 === undefined || s1 === undefined || last === undefined || !Number.isFinite(last))
    return null;
  if (s0 === s1) return "Both lines save the same share, so they are the same line.";
  const year = (t: number) => r.years[t] ?? t;
  const end = year(gap.length - 1);
  const percent = `${Number((Math.abs(last) * 100).toPrecision(2))}%`;
  const betterInTheEnd = r.scenario_steady_state.consumption > r.baseline_steady_state.consumption;

  if (s1 > s0) {
    const ahead = gap.findIndex((g, t) => t > start && g > 0);
    if (last > 0 && ahead > 0)
      return (
        "People end up better off, but not at first. Saving more means consuming less straight " +
        `away, and they only pull ahead in year ${year(ahead)}. Then the gain levels off, because ` +
        "each extra machine adds less than the one before."
      );
    if (last < 0 && betterInTheEnd)
      return (
        `Not yet. In year ${end} people still consume ${percent} less than they would have. The ` +
        "extra machines do pay off later, so run it for more years to see when."
      );
    if (last < 0)
      return (
        `No. In year ${end} people consume ${percent} less than they would have, and they never ` +
        "catch up. The country now has so many machines that keeping them all running takes " +
        "more than the extra ones add."
      );
    return null;
  }
  const behind = gap.findIndex((g, t) => t > start && g < 0);
  if (last < 0 && behind > 0)
    return (
      "People consume more at first, because less is being saved. But old machines wear out and not " +
      `all of them get replaced, so from year ${year(behind)} they consume less than they would have.`
    );
  if (last > 0 && !betterInTheEnd)
    return (
      `So far people consume more, because less is being saved. It does not last: old machines ` +
      "wear out and not all of them get replaced. Run it for more years to see consumption fall behind."
    );
  if (last > 0)
    return (
      "People are better off, now and later. The country was saving too much: keeping all its " +
      "machines running took more than the last ones added."
    );
  return null;
}

const two = (v: number) => String(Number(v.toPrecision(2)));

/** Half the width of the exact 9-in-10 band for output, in % of its normal level, at the end. */
const reach = (r: MonteCarloResponse) => r.series.output_gap?.exact_upper_90.at(-1) ?? 0;

function monteCarloStory(r: MonteCarloResponse): string | null {
  const x = reach(r);
  // A gap is in log points, which read as percent only while they are small.
  if (!(x > 0) || x > 10) return null;
  return (
    `By period ${r.horizon}, 9 in 10 futures have output within about ${two(x)}% of normal. ` +
    "The other 1 in 10 end up further away. You can't tell in advance which grey line you'll get."
  );
}

function whyMonteCarlo(
  was: MonteCarloResponse,
  now: MonteCarloResponse,
  { key, from, to }: { key: string; from: unknown; to: unknown },
): string | null {
  const [a, b] = [reach(was), reach(now)];
  if (!(a > 0) || !(b > 0) || typeof from !== "number" || typeof to !== "number") return null;
  const ratio = b / a;
  const still = Math.abs(ratio - 1) < 0.005;
  const wider = ratio > 1;
  const size = still
    ? "The band for output did not move."
    : ratio >= 1.95
      ? `The band is ${two(ratio) === "2" ? "twice" : `${two(ratio)} times`} as wide.`
      : `The band is ${two(Math.abs(ratio - 1) * 100)}% ${wider ? "wider" : "narrower"}.`;
  const field = key.split(".").at(-1);

  if (field === "seed") {
    const width = (r: MonteCarloResponse) => {
      const s = r.series.output_gap!;
      return s.q95.at(-1)! - s.q05.at(-1)!;
    };
    return Math.abs(width(now) / width(was) - 1) < 0.08
      ? "The grey lines are all new, but the band hardly moved. Over " +
          `${now.n_paths.toLocaleString("en")} futures, good and bad luck mostly even out.`
      : `The grey lines are all new, and the shaded band moved too: ${now.n_paths.toLocaleString("en")} ` +
          "futures are too few to average out the luck. The dashed lines stayed where they were.";
  }
  if (field === "n_paths")
    return (
      "The dashed lines did not move: the future is just as uncertain as before. " +
      (to > from
        ? "With more futures, the shaded band depends less on luck."
        : "With fewer futures, the shaded band depends more on luck.")
    );
  if (field === "horizon") {
    const early = was.horizon < now.horizon ? ratio : 1 / ratio;
    return early < 1.02
      ? "Looking further ahead makes the band no wider here. Old shocks fade as fast as new ones arrive, so the uncertainty levels off."
      : "The further ahead you look, the wider the band, because more shocks have had time to hit.";
  }
  if (field === "sigma" && !still && wider === to > from)
    return wider
      ? `${size} Bigger shocks push the economy further from normal, so it is harder to say where it will end up.`
      : `${size} Smaller shocks leave the economy closer to normal, so it is easier to say where it will end up.`;
  if (field === "persistence" && !still && wider === to > from)
    return wider
      ? `${size} Each shock now takes longer to fade, so new ones pile up on top of old ones.`
      : `${size} Each shock now fades sooner, so fewer of them pile up.`;
  if (key.startsWith("parameters."))
    return still
      ? `${size} This setting does not change how strongly shocks reach output.`
      : `${size} The shocks are exactly the same. What changed is how ${wider ? "strongly" : "weakly"} the economy reacts to them.`;
  return null;
}
