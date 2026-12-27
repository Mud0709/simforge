import type {
  BacktestResponse,
  ForecastCoverageResponse,
  ForecastResponse,
  OverfitResponse,
  SeriesResponse,
  SharpeCoverageResponse,
  WalkForwardResponse,
} from "@/lib/api/client";
import type { Answers } from "./types";
import { count, list, num, percent } from "./words";

export const quantMarkets: Answers = {
  "quant.series.analyse": seriesStory,
  "quant.series.forecast": forecastStory,
  "quant.series.forecast.coverage": forecastCoverageStory,
  "quant.backtest.run": backtestStory,
  "quant.backtest.walk_forward": outOfSampleStory,
  "quant.backtest.walk_forward.coverage": sharpeCoverageStory,
  "quant.backtest.overfit": overfitStory,
};

const whole = (n: number) => n.toLocaleString("en");

// ---------------------------------------------------------------------------------- series

/** What was tested, and whether it is singular. The tests see the series after its transform. */
const TESTED: Record<SeriesResponse["transform"], [string, boolean]> = {
  none: ["this series", true],
  log: ["the log of this series", true],
  difference: ["the step-to-step changes in this series", false],
  simple_return: ["the returns on this series", false],
  log_return: ["the log returns on this series", false],
};

function seriesStory(r: SeriesResponse): string {
  const [what, one] = TESTED[r.transform];
  const it = one ? "it" : "they";
  const Subject = what[0]!.toUpperCase() + what.slice(1);
  const wanders = `${what} ${one ? "wanders off or comes" : "wander off or come"} back`;
  const st = r.stationarity;
  const line = st.deterministic === "ct";
  const home = line ? "a straight trend line" : "a steady level";
  if (!st.run)
    return (
      `It's too early to say whether ${wanders}. The two tests on this page need at least 50 values, ` +
      `and there ${r.summary.n === 1 ? "is" : "are"} only ${r.summary.n} here.`
    );
  switch (st.reading) {
    case "stationary":
      return (
        `${Subject} ${one ? "seems" : "seem"} to come back to ${home} after drifting away from it. ` +
        `Two tests that look at this in opposite ways both say so. That's good evidence from ` +
        `${whole(r.summary.n)} values, but it isn't proof.`
      );
    case "unit_root":
      return (
        `${Subject} ${one ? "seems" : "seem"} to wander off. One test found no clear pull back to ` +
        `${home}, and the other found signs that ${it} ${one ? "doesn't" : "don't"} stay around one. ` +
        (line
          ? "That's evidence, but it isn't proof: a sudden jump or a bend in the trend can look the same."
          : "That's evidence, but it isn't proof: a steady climb or a sudden jump can look the same.")
      );
    case "conflicting":
      return (
        `It isn't clear whether ${wanders}, because the two tests disagree. One found a pull back to ` +
        `${home}, and the other found signs that ${it} ${one ? "doesn't" : "don't"} stay around one. ` +
        (line
          ? "A sudden jump or a bend in the trend can cause that."
          : "A sudden jump or a slow trend can cause that.")
      );
    case "inconclusive":
      return (
        `These ${whole(r.summary.n)} values don't show whether ${wanders}. One test found no clear pull ` +
        `back to ${home}, and the other found no clear sign of wandering. A longer record might settle it.`
      );
    default:
      return (
        `The tests couldn't tell whether ${wanders}. The calculation behind at least one of them ` +
        "breaks down on these values."
      );
  }
}

// -------------------------------------------------------------------------------- forecast

type Method = ForecastResponse["resolved"]["methods"][number];
const DOING: Record<Method, string> = {
  mean: "guessing the average so far",
  naive: "repeating the last value",
  seasonal_naive: "repeating the value from one season ago",
  drift: "carrying on in a straight line from the first value to the last",
  ar: "the AR model, which predicts from the most recent values,",
};
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const plain = (m: Method) => (m === "ar" ? "the AR model" : DOING[m]);

function forecastStory(r: ForecastResponse): string | null {
  const ev = r.evaluation;
  if (!ev)
    return (
      "This run can't say which method forecasts best, because none of them was tested. Set the " +
      "evaluation origins above 0, and each method has to predict past values it wasn't shown."
    );
  // Only methods scored at every origin: the others were not set the same questions.
  const scored = ev.scores.flatMap((s) =>
    s.failed === 0 && s.mae !== null ? [{ ...s, mae: s.mae }] : [],
  );
  if (scored.length === 0) return null;
  const left = ev.scores.filter((s) => s.failed > 0).map((s) => plain(s.method));
  const size = Math.max(...r.plot.values.map(Math.abs));
  // A miss this small is rounding, so say "almost nothing" instead of a string of zeros.
  const miss = (mae: number) => (mae <= 1e-9 * size ? "almost nothing" : num(mae));
  const tests = `${count(ev.origins.length, "point")} in the past`;
  const best = scored.reduce((a, b) => (b.mae < a.mae ? b : a));
  if (scored.length === 1)
    return left.length > 0
      ? null
      : `${capital(plain(best.method))} was the only method tested, so nothing here says which one ` +
          `forecasts best. From ${tests}, it missed by ${miss(best.mae)} on average.`;
  const level = scored.filter((s) => s.mae <= best.mae * 1.01 + 1e-9 * size);
  const excluded =
    left.length > 0 ? ` That leaves out ${list(left)}, which couldn't be tested everywhere.` : "";
  if (level.length > 1)
    return (
      `The best forecasts of this series were almost a tie between ${list(level.map((s) => plain(s.method)))}. ` +
      `Tested from ${tests}, they missed by about ${miss(best.mae)} on average.` +
      (excluded || (level.length < scored.length ? " The other methods missed by more." : ""))
    );
  const bench = scored.find((s) => s.method === ev.benchmark);
  if (best.method === ev.benchmark)
    return (
      `${capital(DOING[best.method])} forecast this series best. Tested from ${tests}, it missed by ` +
      `${miss(best.mae)} on average, and none of the other methods did better.` +
      (excluded || " Another stretch of the series could turn out differently.")
    );
  return (
    `${capital(DOING[best.method])} forecast this series best. Tested from ${tests}, it missed by ` +
    `${miss(best.mae)} on average` +
    (bench ? `, against ${miss(bench.mae)} for just ${DOING[bench.method]}.` : ".") +
    (excluded ||
      (best.worse_than_benchmark
        ? ` It's a close call: once each miss is compared with how jumpy the series was at the time, ${DOING[ev.benchmark]} did better.`
        : " Another stretch of the series could turn out differently."))
  );
}

// ------------------------------------------------------------------------ interval coverage

/** 99.9% of runs land within this much of the true share, by chance (normal approximation). */
const luck = (p: number, runs: number) => 3.29 * Math.sqrt((p * (1 - p)) / runs);
const share = (p: number) => percent(p, 3);

function forecastCoverageStory(r: ForecastCoverageResponse): string | null {
  const row = (name: (typeof r.rows)[number]["row"]) => r.rows.find((x) => x.row === name);
  const walk = r.scenario === "random_walk";
  const real = row(walk ? "naive" : "ar1_fitted");
  const ideal = row(walk ? "naive_known_sigma" : "ar1_known_parameters");
  if (!real || !ideal) return null;
  const promised = `${num(100 * r.level)}%`;
  const caught = `caught the future in ${share(real.coverage)} of ${whole(r.replications)} simulated series`;
  const learned = `${whole(r.n)} past values`;
  const known = `Told the true ${walk ? "size of a typical step" : "rule"}, it caught ${share(ideal.coverage)}.`;
  // On a random walk the long-run share is known exactly; a fitted AR has only the simulation.
  const short =
    real.exact != null
      ? r.level - real.exact >= 0.002
      : real.coverage < r.level - luck(r.level, r.replications);
  if (!short)
    return (
      `The interval ${caught}, and it promises ${promised}. ` +
      (real.exact != null
        ? `With ${learned} to learn from, it can judge how much the series jumps about well enough to keep that promise.`
        : `A gap that small can be luck. The interval was worked out from ${learned}.`)
    );
  if (real.exact != null && real.coverage >= r.level)
    return (
      `The interval ${caught}, and it promises ${promised}. That was partly luck: over very many ` +
      `series it would catch ${share(real.exact)}, because it has to guess the size of a typical step from ` +
      `${learned}, and a guess that's too small makes it too narrow.`
    );
  const less = r.level - real.coverage > 0.03 ? "less often" : "a little less often";
  return (
    `The interval ${caught}, ${less} than the ${promised} it promises. ` +
    (walk
      ? `It has to guess the size of a typical step from ${learned}, and when the guess is too small the interval is too narrow. `
      : `It has to work out the rule from ${learned}, then treats its answer as exact, so it comes out too narrow. `) +
    known
  );
}

// -------------------------------------------------------------------------------- backtest

/** "made 12%", "lost 3.4%". Never says "lost 100%" of money that is not all gone. */
function outcome(x: number, sig = 3): string {
  if (x < 0 && Number((-x * 100).toPrecision(sig)) >= 100) return "lost over 99%";
  if (Math.abs(x) < 5e-6) return "ended where it started";
  return `${x > 0 ? "made" : "lost"} ${percent(Math.abs(x), sig)}`;
}

/** Two outcomes with enough figures to tell them apart. */
function outcomes(a: number, b: number): [string, string] {
  // Three figures, as in the key numbers and the change sentence beside it.
  let sig = 3;
  while (!same(a, b) && sig < 5 && outcome(a, sig) === outcome(b, sig)) sig++;
  return [outcome(a, sig), outcome(b, sig)];
}

/** Within a thousandth of a percent of the starting money: the same result. */
const same = (a: number, b: number) => Math.abs(a - b) < 1e-5;

function backtestStory(r: BacktestResponse): string {
  const { strategy: rule, benchmark: hold } = r;
  const [did, held] = outcomes(rule.total_return, hold.total_return);
  const costs = r.settings.cost_bps > 0 ? "after costs" : "with no costs";
  if (r.ruined)
    return (
      "The rule didn't beat simply holding: it lost everything. It had bet on a fall when the price at " +
      `least doubled in one step. Simply holding ${outcome(hold.total_return)} over the whole stretch.`
    );
  if (r.settings.strategy.kind === "buy_and_hold")
    return (
      `The rule can't beat simply holding, because this rule is simply holding. It ${did} ${costs}. ` +
      "Pick another rule to compare with it."
    );
  if (rule.trades === 0)
    return hold.total_return < 0 && !same(hold.total_return, 0)
      ? `The rule beat simply holding, but only by never trading. It stayed at 0% while holding ${held} ${costs}.`
      : `The rule didn't beat simply holding, because it never traded. It stayed at 0% while holding ${held} ${costs}.`;
  if (same(rule.total_return, hold.total_return))
    return `The rule did just as well as simply holding: both ${did} ${costs}.`;
  const won = rule.total_return > hold.total_return;
  const first = won
    ? rule.total_return > 0
      ? `The rule beat simply holding on these prices: it ${did} ${costs}, while holding ${held}. `
      : `The rule beat simply holding on these prices but still lost money: it ${did} ${costs}, while holding ${held}. `
    : `The rule didn't beat simply holding on these prices: it ${did} ${costs}, while holding ${held}. `;
  return (
    first +
    (r.settings.direction === "long_only"
      ? whyLongOnly(r, won)
      : `It made ${count(rule.trades, "trade")}, and gained on ${percent(rule.hit_rate ?? 0)} of the steps it had a bet on. `) +
    "One stretch of the past proves little, because luck could do this too."
  );
}

/**
 * Long only, the rule earns what holding earns on the steps it is in and pays for its trades, so
 * the gap between the two is the steps it sat out plus the extra costs. The engine compounds
 * (1 − c) per trade, so taking those out leaves the price's own growth, in and out of the market.
 */
function whyLongOnly(
  { strategy: rule, benchmark: hold, settings }: BacktestResponse,
  won: boolean,
) {
  const owned = `It owned the asset ${percent(rule.exposure)} of the time, and `;
  const perTrade = Math.log1p(-settings.cost_bps / 1e4);
  const satOut =
    Math.log1p(hold.total_return) -
    perTrade -
    (Math.log1p(rule.total_return) - rule.trades * perTrade);
  const traded = count(rule.trades, "trade");
  if (won) return `${owned}overall the price fell while it was out. `;
  if (satOut <= 0) return `${owned}the cost of ${traded} left it behind. `;
  return rule.trades > 1 && settings.cost_bps > 0
    ? `${owned}the rises it missed and the cost of ${traded} left it behind. `
    : `${owned}the rises it missed left it behind. `;
}

// --------------------------------------------------------------------------- out of sample

function outOfSampleStory(r: WalkForwardResponse): string {
  const { out_of_sample: oos, benchmark: hold } = r;
  const unseen = "on prices it never saw";
  const [did, held] = outcomes(oos.total_return, hold.total_return);
  if (r.ruined)
    return (
      `The rule failed ${unseen}: it lost everything. It had bet on a fall when the price at least doubled ` +
      `in one step. Simply holding ${outcome(hold.total_return)} over the same stretch.`
    );
  if (oos.trades === 0)
    return (
      `The rule never traded ${unseen}, so this run can't say whether it still works. It stayed at 0% ` +
      `while simply holding ${held}.`
    );
  const costs = r.settings.cost_bps > 0 ? " after costs" : "";
  const train = r.folds.flatMap((f) => (f.train_sharpe === null ? [] : [f.train_sharpe]));
  const scored = train.length > 0 && train.length === r.folds.length;
  const before = scored ? train.reduce((a, b) => a + b, 0) / train.length : null;
  // "Still" only if it had gained on the prices it was tuned on.
  const still = before !== null && before > 0 ? "still " : "";
  const tie = same(oos.total_return, hold.total_return);
  const ahead = !tie && oos.total_return > hold.total_return;
  const gained = oos.total_return > 5e-6;
  const first = tie
    ? `The rule did no better than simply holding ${unseen}: both ${did}${costs}.`
    : gained
      ? ahead
        ? `The rule ${still}worked ${unseen}: it ${did}${costs}, while simply holding ${held}.`
        : `The rule ${still}made money ${unseen}, but less than simply holding: it ${did}${costs}, while holding ${held}.`
      : ahead
        ? `The rule didn't make money ${unseen}: it ${did}${costs}, though simply holding did worse and ${held}.`
        : `The rule didn't work ${unseen}: it ${did}${costs}, while simply holding ${held}.`;
  if (oos.sharpe === null || before === null) return first;
  return (
    first +
    " Its Sharpe ratio (gains against ups and downs) went from " +
    `${num(before, 2)}${train.length > 1 ? " on average" : ""} on the old prices to ${num(oos.sharpe, 2)}.` +
    (oos.sharpe < before - 0.05
      ? " A drop is common: the settings suit the old prices."
      : " It didn't drop this time.") +
    howSure(r)
  );
}

/** The new prices are one sample too: the usual range for the ratio, and whether 0 is in it. */
function howSure(r: WalkForwardResponse): string {
  const range = r.uncertainty.lo_interval;
  if (!range) return " One stretch of prices proves little.";
  const [low, high] = range;
  const ends = ` Its 95% range, ${num(low, 2)} to ${num(high, 2)}, `;
  return ends + (low <= 0 && high >= 0 ? "includes 0, so it could be luck." : "leaves out 0.");
}

// -------------------------------------------------------------------- Sharpe ratio coverage

function sharpeCoverageStory(r: SharpeCoverageResponse): string | null {
  const lo = r.rows.find((x) => x.row === "lo");
  if (!lo) return null;
  const caught = `caught the true value in ${share(lo.coverage)} of ${whole(r.replications)} simulated series`;
  // The large-sample share where it isn't 95%; otherwise what this run shows beyond chance.
  const limitShort = lo.limit != null && lo.limit < 0.945;
  const short = limitShort || lo.coverage < 0.95 - luck(0.95, r.replications);
  if (short)
    return (
      `You can be less sure of a Sharpe ratio than its usual 95% interval says: the interval ${caught}` +
      (lo.coverage >= 0.95 ? ", but that was partly luck. " : ". ") +
      (r.scenario === "ar1"
        ? "Here each return partly repeats the one before, so " +
          `${whole(r.n)} returns tell you less than ${whole(r.n)} separate ones would, and the interval comes out too narrow.`
        : r.scenario === "iid_t5" && r.sharpe !== 0
          ? "Here extreme returns turn up more often than the interval allows for, so it comes out too narrow."
          : `It relies on having a long record, and ${whole(r.n)} returns may be too few.`)
    );
  const either = 1.96 * Math.sqrt((1 + r.sharpe ** 2 / 2) / r.n);
  const zero = either > Math.abs(r.sharpe) && r.sharpe !== 0;
  return (
    `You can be sure of a Sharpe ratio of ${num(r.sharpe)} only to within about ${num(either, 2)} either way ` +
    `after ${whole(r.n)} returns${zero ? ", which often isn't enough to rule out zero" : ""}. ` +
    `That is the usual 95% interval, and it ${caught}, about as often as it promises.` +
    (zero ? "" : " To halve that range you'd need about four times as many returns.")
  );
}

// ------------------------------------------------------------------------------ overfitting

const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

function overfitStory(r: OverfitResponse): string {
  const { best, null: shuffled } = r;
  const tried = r.resolved.trials;
  const p = shuffled.p_value;
  if (best.in_sample_sharpe === null || p === null)
    return (
      "There's no best rule to judge here. None of the settings had returns that could be scored: they " +
      "either never changed value or lost everything."
    );
  const rule = tried === 1 ? "This rule" : "The best rule";
  const early = tried === 1 ? "the first part of the prices" : "the prices used to pick it";
  const top = tried === 1 ? "it" : `the best of the ${tried} settings`;
  const later =
    best.out_of_sample_sharpe === null
      ? "On the later prices it couldn't be scored"
      : `On the later prices it ${best.out_of_sample_sharpe > 0 ? "gained" : "didn't gain"} on average` +
        (best.out_of_sample_rank !== null && best.ranked > 1
          ? ` and came ${ordinal(best.out_of_sample_rank)} of ${best.ranked}`
          : "");
  if (best.in_sample_sharpe <= 0)
    return `${rule} isn't good: it didn't gain on average even on ${early}. ${later}.`;
  const matched = `${shuffled.exceed === 0 ? "none" : whole(shuffled.exceed)} of ${whole(shuffled.reps)} tries`;
  if (p > 0.05)
    return (
      `${rule} could ${p > 0.2 ? "easily " : ""}be just lucky. When the price moves were shuffled into a ` +
      `random order, leaving no pattern in them, ${top} still did at least as well in ${matched}. ${later}.`
    );
  return (
    `${rule} did better than luck usually manages on ${early}. With the price moves ` +
    `shuffled into a random order, ${top} did as well in ${matched}. ${later}` +
    ((best.out_of_sample_sharpe ?? 0) > 0
      ? ", which still doesn't show that it will make money."
      : ", so the pattern may not have lasted.")
  );
}
