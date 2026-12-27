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
import { isModelResponse, type ModelId } from "@/lib/api/models";
import { kitModule } from "@/lib/foundations/kit";
import { isKit } from "@/lib/foundations/kit/ids";
import { economy } from "./answers/economy";
import { foundations } from "./answers/foundations";
import { physicsMotion } from "./answers/physicsMotion";
import { physicsSystems } from "./answers/physicsSystems";
import { quantData } from "./answers/quantData";
import { quantMarkets } from "./answers/quantMarkets";
import type { Answers } from "./answers/types";
import { num } from "./answers/words";
import { changedInputs } from "./readings";
import { type Setting, type Throw, whyProjectile } from "./whyProjectile";

const ANSWERS: Answers = {
  "economy.solow": solowStory,
  ...physicsMotion,
  ...physicsSystems,
  ...foundations,
  ...economy,
  ...quantData,
  ...quantMarkets,
};

export function explain(previous: ModelResponse | null, current: ModelResponse): string | null {
  const answer = ANSWERS[current.model.id as ModelId] as
    ((r: ModelResponse) => string | null) | undefined;
  if (answer) return answer(current);
  if (isKit(current)) return kitModule(current).answer(current);
  const changed = changedInputs(previous, current);
  const only = changed?.length === 1 ? changed[0]! : null;
  // The same settings again say the same thing as the first time.
  const first = !changed?.length;
  if (isModelResponse(current, "economy.nk3.monte_carlo")) {
    if (first) return monteCarloStory(current);
    return only && previous && isModelResponse(previous, "economy.nk3.monte_carlo")
      ? whyMonteCarlo(previous, current, only)
      : null;
  }
  if (first && isModelResponse(current, "physics.projectile")) return firstThrow(current);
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
  "parameters.wind_speed": "wind",
};

/** A first throw has nothing to be compared with, so it gets its distance and what adds to it. */
function firstThrow(r: ProjectileResponse): string | null {
  const { range, drag, wind } = asThrow(r);
  if (wind && drag > 0 && Math.abs(range) > 0.005) {
    if (range < 0)
      return `The wind blew this throw back: it landed ${num(-range)} m behind the cannon. Less wind would let it go further.`;
    return wind > 0
      ? `This throw went ${num(range)} m with the wind behind it. More wind would make it go further.`
      : `This throw went ${num(range)} m against the wind. Less wind would make it go further.`;
  }
  if (!(range > 0.005)) return null; // straight up: nothing makes it go further but the angle
  const help = drag > 0 ? "A faster launch, thinner air or weaker" : "A faster launch or weaker";
  return `This throw went ${num(range)} m. ${help} gravity would make it go further.`;
}

const asThrow = ({ parameters: p, analytical: a }: ProjectileResponse): Throw => ({
  speed: p.initial_speed!,
  angle: p.launch_angle_deg!,
  height: p.launch_height!,
  mass: p.mass!,
  drag: p.drag_coefficient!,
  gravity: p.gravity!,
  wind: p.wind_speed ?? 0,
  // cos 90° is not exactly 0 in the computer, which leaves a range of about 1e-15 m.
  range: p.launch_angle_deg === 90 && !p.wind_speed ? 0 : a.range,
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
  if (s0 === s1) return "Saving didn't change in this run, so both lines are the same.";
  const year = (t: number) => r.years[t] ?? t;
  const end = year(gap.length - 1);
  const less = `${Number((Math.abs(last) * 100).toPrecision(2))}% less`;
  const betterInTheEnd = r.scenario_steady_state.consumption > r.baseline_steady_state.consumption;

  if (s1 > s0) {
    const ahead = gap.findIndex((g, t) => t > start && g > 0);
    if (last > 0 && ahead > 0)
      return (
        "Saving more lets people consume more in the end, but only up to a point. They consume less " +
        `straight away, pull ahead in year ${year(ahead)}, and then the gain levels off, because ` +
        "each extra machine adds less than the one before."
      );
    if (last < 0 && betterInTheEnd)
      return (
        `Saving more hasn't paid off for people yet. In year ${end} they still consume ` +
        `${less} than they would have. The extra machines pay off later, so run it for more years.`
      );
    if (last < 0)
      return (
        `Saving more made the country produce more, but people consume less: ${less} in year ${end} than ` +
        "they would have, and they never catch up. There are now so many machines that keeping " +
        "them all running takes more than the extra ones add."
      );
    return null;
  }
  const behind = gap.findIndex((g, t) => t > start && g < 0);
  if (last < 0 && behind > 0)
    return (
      "Saving less paid off for people only for a while. They consume more at first. But " +
      `old machines wear out and not all of them get replaced, so from year ${year(behind)} they ` +
      "consume less than they would have."
    );
  if (last > 0 && !betterInTheEnd)
    return (
      "Saving less lets people consume more so far, but it won't last. Old machines wear out " +
      "and not all of them get replaced. Run it for more years to see consumption fall behind."
    );
  if (last > 0)
    return (
      "Saving less lets people consume more, now and later, although the country produces less. " +
      "It was saving too much: keeping all " +
      "its machines running took more than the last ones added."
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
    `A forecast for period ${r.horizon} could easily be wrong by ${two(x)}% either way. 9 in 10 ` +
    "futures end up inside that range, and the other 1 in 10 land further out."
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
    ? "A forecast could be wrong by just as much as before."
    : `A forecast could now be wrong by ${
        two(ratio) === "2"
          ? "twice as much"
          : ratio >= 1.95
            ? `${two(ratio)} times as much`
            : `${two(Math.abs(ratio - 1) * 100)}% ${wider ? "more" : "less"}`
      }.`;
  const field = key.split(".").at(-1);

  if (field === "seed") {
    const width = (r: MonteCarloResponse) => {
      const s = r.series.output_gap!;
      return s.q95.at(-1)! - s.q05.at(-1)!;
    };
    return Math.abs(width(now) / width(was) - 1) < 0.08
      ? "A new seed doesn't make the forecast any better or worse. The grey lines are all new, but the band hardly moved: over " +
          `${now.n_paths.toLocaleString("en")} futures, good and bad luck mostly even out.`
      : `The grey lines are all new, and the shaded band moved too: ${now.n_paths.toLocaleString("en")} ` +
          "futures are too few to average out the luck. The dashed lines stayed where they were.";
  }
  if (field === "n_paths")
    return (
      "A forecast could be wrong by just as much as before, so the dashed lines didn't move. " +
      (to > from
        ? "With more futures, the shaded band depends less on luck."
        : "With fewer futures, the shaded band depends more on luck.")
    );
  if (field === "horizon") {
    const early = was.horizon < now.horizon ? ratio : 1 / ratio;
    return early < 1.02
      ? "Forecasting further ahead is no more likely to be wrong here. Old shocks fade as fast as new ones arrive, so the band stops growing."
      : "The further ahead you forecast, the more wrong you could be, because more shocks have had time to hit.";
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
