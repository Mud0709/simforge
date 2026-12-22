import type {
  AdAsResponse,
  ImpulseResponse,
  MultiplierResponse,
  Nk3Response,
  SchoolsResponse,
  SensitivityResponse,
} from "@/lib/api/client";
import type { Answers } from "./types";
import { count, list, num, percent } from "./words";

/** A shock as all three shock models send it. */
interface Shock {
  kind: string;
  profile: { size: number; start_period: number; persistence: number };
}
interface Peak {
  at: number;
  value: number;
}

const real = (shocks: readonly Shock[]) => shocks.filter((s) => s.profile.size !== 0);
const biggest = (shocks: readonly Shock[]) =>
  Math.max(...shocks.map((s) => Math.abs(s.profile.size)));
/** Small enough beside `scale` to be rounding, not an effect. */
const none = (v: number, scale: number) => Math.abs(v) <= 1e-9 * scale;

/** By the end, no shock still has more than 5% of its size left. */
const faded = (shocks: readonly Shock[], end: number) =>
  shocks.every(({ profile: p }) => p.persistence ** (end - p.start_period) <= 0.05);

/** The first point furthest from `centre`. */
function peakOf(y: readonly number[], centre = 0): Peak {
  let at = 0;
  y.forEach((v, i) => {
    if (Math.abs(v - centre) > Math.abs(y[at]! - centre)) at = i;
  });
  return { at, value: y[at] ?? 0 };
}

/** The last three points are all within 5% of the biggest distance from `centre`. */
const settled = (y: readonly number[], centre = 0) => {
  const limit = 0.05 * Math.abs(peakOf(y, centre).value - centre);
  return y.slice(-3).every((v) => Math.abs(v - centre) <= limit);
};

/** A gap in log points: close to a percentage up to 10, and only then called one. */
const gap = (v: number) =>
  Math.abs(v) <= 10 ? `${num(Math.abs(v), 2)}%` : `${num(Math.abs(v), 2)} log points`;
const points = (v: number) => {
  const n = num(Math.abs(v), 2);
  return `${n} percentage ${n === "1" ? "point" : "points"}`;
};
const output = (v: number) => `${gap(v)} ${v > 0 ? "above" : "below"} normal`;
const inflation = (v: number) => `${points(v)} ${v > 0 ? "above" : "below"} target`;

// Multiplier: how far does extra spending spread?

function multiplier(r: MultiplierResponse): string | null {
  const shocks = real(r.shocks);
  if (shocks.length === 0)
    return "Extra spending had nothing to spread in this run, because none was added. The two lines are the same.";
  const { mpc = 0, tax_rate = 0, import_propensity = 0 } = r.parameters;
  const again = mpc * (1 - tax_rate) - import_propensity;
  const k = num(r.summary.multiplier);
  const dy = r.deviation;
  const end = r.periods.at(-1) ?? r.horizon;
  const last = dy.at(-1) ?? 0;
  const peak = peakOf(dy);
  const moved = (v: number) => `${num(Math.abs(v))} ${v > 0 ? "higher" : "lower"}`;
  const [only] = shocks;

  if (shocks.length > 1 || !only) {
    const each = `Extra spending that lasts spreads until output is up by about ${k} for every 1 spent.`;
    if (none(peak.value, biggest(shocks)))
      return `${each} But these ${shocks.length} changes cancel out, so output didn't move.`;
    return (
      `${each} ` +
      (Math.abs(last) <= 0.05 * Math.abs(peak.value)
        ? `These ${shocks.length} changes together left output ${moved(peak.value)} in period ` +
          `${peak.at}, and by period ${end} it was close to where it would have been.`
        : `These ${shocks.length} changes together leave output ${moved(last)} in period ${end} ` +
          "than it would have been.")
    );
  }

  const tax = only.kind === "lump_sum_tax";
  const up = only.profile.size > 0;
  if (tax && mpc === 0)
    return (
      "Changing this tax doesn't spread at all. The MPC is 0, so people don't change what they " +
      "spend when their income changes, and output stays the same."
    );

  if (only.profile.persistence < 1) {
    const what = tax ? (up ? "tax rise" : "tax cut") : up ? "extra spending" : "spending cut";
    if (peak.at === dy.length - 1)
      return (
        `This ${what} is still spreading when the run ends. Output is ${moved(last)} in period ` +
        `${end} and still ${last > 0 ? "rising" : "falling"}. The change fades, so output comes ` +
        `back ${last > 0 ? "down" : "up"} if you run it for longer.`
      );
    const back = Math.abs(last) <= 0.05 * Math.abs(peak.value);
    return (
      `This ${what} spreads ${back ? "for a while and then dies away" : "but is dying away"}. Output is ` +
      `${moved(peak.value)} in period ${peak.at}, the biggest change it makes. ` +
      (back
        ? `By period ${end} it is close to where it would have been.`
        : `It is still ${moved(last)} in period ${end}.`)
    );
  }

  const goal = r.summary.long_run_deviation;
  if (goal === null) return null;
  const total =
    Math.abs(last) >= 0.95 * Math.abs(goal)
      ? `Here that adds up to about ${num(Math.abs(goal))} a period.`
      : `By period ${end} output is ${moved(last)}, on its way to about ${num(Math.abs(goal))}.`;
  if (tax) {
    const t = num(Math.abs(r.summary.tax_multiplier));
    return up
      ? `A tax rise spreads like a spending cut, but less far: output ends up about ${t} lower for ` +
          `every 1 taken, against ${k} for a spending cut. People pay part of the tax by saving ` +
          `less, so the first round is smaller. ${total}`
      : `A tax cut spreads less far than extra spending: output ends up about ${t} higher for ` +
          `every 1 handed back, against ${k} for every 1 spent. People save part of the cut, so ` +
          `the first round is smaller. ${total}`;
  }
  if (again < 0.005)
    return (
      `${up ? "Extra spending" : "A spending cut"} hardly spreads here: output ends up about ` +
      `${k} ${up ? "higher" : "lower"} for every 1 ${up ? "spent" : "cut"}. Almost none of any ` +
      "extra income is spent again at home. It is saved, taxed or spent on imports."
    );
  const round = `with each round about ${percent(again)} of the one before.`;
  return up
    ? `Extra spending spreads until output is up by about ${k} for every 1 spent. Firms pay it out ` +
        `as wages, people spend part of that at other firms, and so on, ${round} ${total}`
    : `A spending cut spreads until output is down by about ${k} for every 1 cut. Firms pay out ` +
        `less, so people spend less at other firms, and so on, ${round} ${total}`;
}

// AD-AS: does a shock change output for good?

function adAs(r: AdAsResponse): string | null {
  const shocks = real(r.shocks);
  if (shocks.length === 0)
    return "There was no shock in this run, so output stayed at its normal level and prices didn't move.";
  const x = r.output_gap;
  const end = r.periods.at(-1) ?? r.horizon;
  const last = x.at(-1) ?? 0;
  const peak = peakOf(x);
  const size = biggest(shocks);
  if (none(peak.value, size))
    return "These shocks cancelled each other out, so they didn't change output at all.";
  const [first] = shocks;
  const only = shocks.length === 1 && first ? first : null;
  const these = only ? "This shock" : "These shocks";

  if (!settled(x))
    return peak.at === x.length - 1
      ? `${these} ${only ? "hasn't" : "haven't"} changed output for good, but the run ends too ` +
          `soon to show it. Output is ${output(peak.value)} in period ${end}, the furthest so ` +
          "far. Run it for more periods to see it turn back."
      : `${these} won't change output for good, but the effect hasn't worn off yet. Output was ` +
          `about ${output(peak.value)} in period ${peak.at} and is still about ${output(last)} in ` +
          `period ${end}. Run it for more periods to see it get back.`;

  const star = r.summary.long_run_price_change;
  const p = r.price;
  const pEnd = p.at(-1) ?? 0;
  const higher = (v: number) => `${gap(v)} ${v > 0 ? "higher" : "lower"}`;
  const prices = none(star, size)
    ? settled(p)
      ? "Prices ended close to where they started too."
      : `Prices are still about ${higher(pEnd)} than at the start.`
    : Math.abs(pEnd - star) <= 0.05 * Math.abs(star)
      ? `What lasts is the change in prices, which end up about ${higher(star)}.`
      : `What lasts is the change in prices, which are heading for about ${higher(star)}.`;
  const back = `by period ${end} it was close to normal again`;
  const start = `${these} didn't change output for good.`;
  const high = `about ${output(peak.value)} in period ${peak.at}`;

  if (!only) return `${start} Output was furthest off at ${high}, and ${back}. ${prices}`;
  const up = peak.value > 0;
  if (only.kind === "cost_push")
    return (
      `${start} ${up ? "Lower costs pushed prices down and output up" : "Higher costs pushed prices up and output down"}, ` +
      `to ${high}. The shock faded, and ${back}. ${prices}`
    );
  if (!faded(shocks, end))
    return (
      `${start} Output was ${high}, but people bought ${up ? "less as prices rose" : "more as prices fell"}, ` +
      `and ${back}. ${prices}`
    );
  const other = peakOf(x.map((v) => (v > 0 === up ? 0 : v)));
  const swing =
    Math.abs(other.value) >= 0.2 * Math.abs(peak.value)
      ? `, then swung to about ${output(other.value)} because prices had ${up ? "gone up" : "come down"}`
      : "";
  return `${start} Output was ${high}${swing}. The shock faded, and ${back}. ${prices}`;
}

// New Keynesian model: can the central bank bring the economy back to normal?

function nk3(r: Nk3Response): string | null {
  const shocks = real(r.shocks);
  if (shocks.length === 0)
    return (
      "The central bank had nothing to bring back to normal in this run. There was no shock, so " +
      "output and inflation never moved."
    );
  const size = biggest(shocks);
  const [x, pi, rate] = [r.output_gap, r.inflation_gap, r.rate_gap];
  const [px, ppi, pr] = [peakOf(x), peakOf(pi), peakOf(rate)];
  if (none(px.value, size) && none(ppi.value, size))
    return (
      "The central bank had nothing to bring back to normal in this run. The shocks cancelled " +
      "each other out, so output and inflation never moved."
    );
  const end = r.periods.at(-1) ?? r.horizon;
  const goal = r.summary.steady_state_inflation_gap;
  const stays = !none(goal, size);
  const [first] = shocks;
  const only = shocks.length === 1 && first ? first : null;
  const more = (v: number) => (v > 0 ? "higher" : "lower");

  if (!settled(x) || !settled(pi, goal)) {
    const now = `In period ${end} output is ${settled(x) ? "close to normal" : `about ${output(x.at(-1)!)}`} and inflation is about ${inflation(pi.at(-1)!)}.`;
    return (
      `The central bank hasn't brought this economy back to normal yet. ${now} ` +
      (stays
        ? "Run it for more periods and output gets back, but inflation settles at about " +
          `${inflation(goal)}.`
        : "It does get there, so run it for more periods.")
    );
  }

  if (stays) {
    const reason =
      only && only.kind !== "monetary"
        ? `Demand stays ${only.profile.size > 0 ? "stronger" : "weaker"} for good, so interest ` +
          `rates must stay ${more(goal)}, and this bank only keeps them ${more(goal)} while ` +
          `inflation is ${goal > 0 ? "above" : "below"} target.`
        : only
          ? `The bank keeps setting interest rates ${points(only.profile.size)} ` +
            `${more(only.profile.size)} than its rule says, so inflation has to stay ` +
            `${goal > 0 ? "above" : "below"} target to cancel that out.`
          : "Part of the shock never fades, and this bank's rule only makes up for it while " +
            "inflation is off target.";
    return (
      "The central bank got output back to normal, but not inflation. Inflation settles at about " +
      `${inflation(goal)}. ${reason}`
    );
  }

  const far =
    `Output got to about ${output(px.value)} in period ${px.at}, and inflation to about ` +
    `${inflation(ppi.value)}${ppi.at === px.at ? "" : ` in period ${ppi.at}`}.`;
  if (only?.kind === "monetary")
    return (
      `The central bank knocked this economy off itself, and it was back to normal by period ${end}. ` +
      `The bank set interest rates ${points(only.profile.size)} ${more(only.profile.size)} than its ` +
      `rule says, then went back to the rule. ${far}`
    );
  const did = none(pr.value, size)
    ? "The shocks faded without the bank having to move interest rates."
    : `The bank ${pr.value > 0 ? "raised" : "cut"} the real interest rate by up to ` +
      `${points(pr.value)}, which ${pr.value > 0 ? "slowed spending" : "got people spending more"}, ` +
      (faded(shocks, end)
        ? `and the ${only ? "shock" : "shocks"} faded too.`
        : "and that brought both back.");
  return `The central bank brought this economy back to normal by period ${end}. ${far} ${did}`;
}

// Impulse responses: how long does a shock last?

function impulse(r: ImpulseResponse): string | null {
  const { output_gap: x, inflation_gap: pi } = r.summary;
  const ran = count(r.horizon - 1, "period");
  const periods = (n: number) => count(n, "period");
  // Never off its long-run value: a flexible-price corner where inflation jumps straight there.
  const still = (m: typeof x) => m.half_life === null && m.peak_value === m.steady_state;
  if (still(x)) return null;

  if (r.shock.profile.persistence === 1) {
    const level = `Inflation ${still(pi) ? "goes straight to" : "heads for"} a new level, about ${inflation(pi.steady_state)}, and stays there.`;
    return x.half_life === null
      ? "This shock lasts for good, and its effect on output lasts longer than this run. After " +
          `${ran} output still hasn't stayed below half its biggest gap, about ${output(x.peak_value)}. ` +
          level
      : "This shock lasts for good, but its effect on output doesn't. Output gets to about " +
          `${output(x.peak_value)}, and ${periods(x.half_life)} later half of that or less is left. ` +
          level;
  }
  if (still(pi)) return null;
  const [hx, hpi] = [x.half_life, pi.half_life];
  const slowly = "Each period's inflation starts from the last one's, so it fades slowly.";
  if (hx === null && hpi === null)
    return (
      `This shock lasts longer than this run. After ${ran} neither output nor inflation has ` +
      "stayed below half its biggest gap. Run it for more periods to see it fade."
    );
  if (hpi === null)
    return (
      `This shock lasts longer in inflation than in output. Output takes ${periods(hx!)} to fall ` +
      `from its peak to half of it, but after ${ran} inflation still hasn't. ${slowly}`
    );
  if (hx === null)
    return (
      `This shock lasts longer in output than in inflation. Inflation takes ${periods(hpi)} to ` +
      `fall from its peak to half of it, but after ${ran} output still hasn't stayed that low.`
    );
  const i = `Inflation gets to about ${inflation(pi.peak_value)} and takes ${periods(hpi)} to fall to half that.`;
  const o = `Output gets to about ${output(x.peak_value)} and takes ${periods(hx)}.`;
  if (hpi > hx) return `This shock lasts longer in inflation than in output. ${i} ${o} ${slowly}`;
  return hpi < hx
    ? `This shock lasts longer in output than in inflation. ${i} ${o}`
    : `This shock lasts about as long in output as in inflation. ${i} ${o}`;
}

// Schools: does the answer depend on which school you ask?

function schools(r: SchoolsResponse): string | null {
  if (r.schools.length < 2) return null;
  /** One gap at its furthest, in the school where it goes furthest and the one where it goes least. */
  const compare = (key: "output_gap" | "inflation_gap") => {
    const rows = r.schools
      .map((s) => ({ name: s.name.replace(/ \(.*$/, ""), value: peakOf(s[key]).value }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const [most, least] = [rows[0]!, rows.at(-1)!];
    const ratio =
      most.value * least.value > 0 ? most.value / least.value : Number.POSITIVE_INFINITY;
    return { most, least, ratio };
  };
  const [x, pi] = [compare("output_gap"), compare("inflation_gap")];
  if (!x.most.value || !pi.most.value) return null;
  const say = (
    what: string,
    c: ReturnType<typeof compare>,
    how: (v: number) => string,
    second: boolean,
  ) =>
    c.ratio <= 1.05
      ? `All three ${second ? "still " : ""}have ${what.toLowerCase()} getting to about ${how(c.most.value)}.`
      : `${what} gets to about ${how(c.most.value)} with the ${c.most.name} assumptions, ` +
        `against about ${how(c.least.value).replace(/ (percentage|above|below).*$/, "")} with the ${c.least.name} ones.`;
  const o = (second: boolean) => say("Output", x, output, second);
  const i = (second: boolean) => say("Inflation", pi, inflation, second);
  if (x.ratio <= 1.05 && pi.ratio <= 1.05)
    return `The answer hardly depends on which school you ask in this run. ${o(false)} ${i(false)}`;
  return (
    "The answer depends on which school you ask. " +
    (pi.ratio >= x.ratio ? `${i(false)} ${o(true)}` : `${o(false)} ${i(true)}`) +
    " The only differences are how fast prices react and how much interest rates change spending."
  );
}

// Sensitivity: which setting matters most?

const SETTING: Record<string, string> = {
  a: "how strongly spending reacts to interest rates (a)",
  kappa: "how fast prices react (κ)",
  phi_pi: "how strongly the bank reacts to inflation (φ_π)",
  phi_x: "how strongly the bank reacts to output (φ_x)",
  beta: "the link between output and unemployment (β)",
};
const SYMBOL: Record<string, string> = {
  a: "a",
  kappa: "κ",
  phi_pi: "φ_π",
  phi_x: "φ_x",
  beta: "β",
};
const OUTCOME: Record<string, [name: string, unit: string]> = {
  asymptotic_half_life: ["the half-life of a gap", " periods"],
  spectral_radius: ["the share of a gap left after each period", ""],
  sacrifice_ratio: ["the output lost for each point of inflation removed", " log points"],
  cumulative_output: ["the output gap added up over the run", " log points"],
  cumulative_unemployment: ["the unemployment gap added up over the run", " percentage points"],
  inflation_long_run: ["the inflation gap that stays", " percentage points"],
};

/** Two numbers with enough figures to look different. */
function apart(a: number, b: number): [string, string] {
  for (let sig = 2; sig < 6; sig++)
    if (num(a, sig) !== num(b, sig)) return [num(a, sig), num(b, sig)];
  return [num(a, 6), num(b, 6)];
}

function sensitivity(r: SensitivityResponse): string | null {
  const [outcome, unit] = OUTCOME[r.outcome] ?? [];
  if (!outcome || unit === undefined) return null;
  const base = r.base_value;
  if (base === null)
    return `Which setting matters most can't be answered here, because ${outcome} has no value with these settings.`;
  const by = percent(r.delta);
  const symbols = (rows: { parameter: string }[]) =>
    list(rows.map((t) => SYMBOL[t.parameter] ?? t.parameter));
  const ranked = r.tornado.filter((t) => t.swing !== null);
  const lost = r.tornado.filter((t) => t.swing === null);
  const tips = lost.filter((t) =>
    [t.low_reason, t.high_reason].some((x) => x?.startsWith("unstable")),
  );
  const top = ranked[0];
  const from = (t: (typeof ranked)[number]) => {
    const [p, q] = apart(t.low_parameter_value, t.high_parameter_value);
    const [lo, hi] = apart(t.low!, t.high!);
    return `Moving ${SYMBOL[t.parameter]} from ${p} to ${q} takes ${outcome} from ${lo} to ${hi}${unit}.`;
  };
  const dead = (t: (typeof ranked)[number]) => none(t.swing!, Math.abs(base));

  if (tips.length > 0)
    return (
      `The ${tips.length === 1 ? "setting that matters most here is" : "settings that matter most here are"} ` +
      `${symbols(tips)}. Moving ${tips.length === 1 ? "it" : `${tips.length === 2 ? "either" : "any"} of them`} by ${by} can make this ` +
      "economy unstable, so a shock never dies out." +
      (top && !dead(top)
        ? ` Of the others, changing ${SYMBOL[top.parameter]} matters most. ${from(top)}`
        : "")
    );
  if (!top)
    return `Which setting matters most can't be answered here, because ${outcome} loses its value as soon as a setting moves by ${by}.`;
  if (dead(top)) {
    const own =
      r.outcome === "asymptotic_half_life" && r.preset.endsWith(".persistent")
        ? " The shock itself fades more slowly than the economy recovers, so only the shock decides it."
        : "";
    return (
      `None of ${lost.length ? "the settings that could be compared" : "these settings"} matters here. ` +
      `Moving each one by ${by} leaves ${outcome} at ${num(base)}${unit}.${own}`
    );
  }
  // The bars rank by |high - low|. Where a result turns between the two ends, that can hide a
  // bigger move away from the starting value, so say both.
  const spread = (t: (typeof ranked)[number]) =>
    Math.max(t.low!, t.high!, base) - Math.min(t.low!, t.high!, base);
  const widest = ranked.reduce((a, b) => (spread(b) > spread(a) * (1 + 1e-9) ? b : a), top);
  if (widest !== top)
    return (
      `Which setting matters most is not clear-cut here. Changing ${SYMBOL[top.parameter]} makes the biggest ` +
      `difference between its low and high values, but changing ${SYMBOL[widest.parameter]} takes ${outcome} ` +
      `further from where it started, ${num(base)}${unit}.`
    );
  const tied = ranked.filter((t) => t.tied && none(t.swing! - top.swing!, Math.abs(top.swing!)));
  const zero = ranked.filter((t) => dead(t) && t.base_parameter_value !== 0);
  const least = ranked.at(-1)!;
  const rest = lost.length
    ? `This run can't compare ${symbols(lost)}, because ${outcome} has no value once ${lost.length === 1 ? "it moves" : "they move"} by ${by}.`
    : zero.length
      ? `Changing ${symbols(zero)} makes no difference to it.`
      : least.base_parameter_value === 0
        ? `${SYMBOL[least.parameter]} starts at 0, so moving it by ${by} does nothing.`
        : tied.includes(least)
          ? ""
          : `Changing ${SYMBOL[least.parameter]} matters least.`;
  if (tied.length > 1)
    return (
      `The settings that matter most here are ${symbols(tied)}, ` +
      `${tied.length === 2 ? "both" : "all"} by the same amount. ${from(top)} ${rest}`
    ).trim();
  return `The setting that matters most here is ${SETTING[top.parameter]}. ${from(top)} ${rest}`.trim();
}

export const economy: Answers = {
  "economy.multiplier": multiplier,
  "economy.ad_as": adAs,
  "economy.nk3": nk3,
  "economy.nk3.impulse_responses": impulse,
  "economy.nk3.schools": schools,
  "economy.nk3.sensitivity": sensitivity,
};
