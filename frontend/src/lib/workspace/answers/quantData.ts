import type {
  CleanResponse,
  CorrelationResponse,
  CoverageResponse,
  ExploreResponse,
  OlsCoverageResponse,
  OlsResponse,
  ProfileResponse,
} from "@/lib/api/client";
import { formatSig } from "@/lib/format";
import type { Answers } from "./types";
import { count, list, num, percent } from "./words";

/** A column's name in quotes, cut when very long: names come from the user's file. */
export function quoted(name: string): string {
  const text = [...name.replace(/\s+/g, " ").trim()];
  if (text.length === 0) return "a column with no name";
  return `“${text.length > 24 ? `${text.slice(0, 23).join("")}…` : text.join("")}”`;
}

/** A number from the user's file, which can have any size. */
const amount = (v: number) => {
  const a = Math.abs(v);
  return v === 0 || (a >= 1e-3 && a < 1e6) ? num(v) : formatSig(v, 3).replace("-", "−");
};

/** A share as a percentage, never "100%" or "0%" when it is only close to it. */
function share(v: number, sig = 3): string {
  if (v < 1 && Number((v * 100).toPrecision(sig)) >= 100) return "just under 100%";
  if (v > 0 && v < 0.001) return "under 0.1%";
  return percent(v, sig);
}

type Column = ProfileResponse["columns"][number];

/** The kinds of value in a column read as text, when there is more than one. */
function mixture({ kind_counts: k }: Column): string | null {
  const kinds = [
    k.number + k.leading_zero_number > 0 && "numbers",
    k.date > 0 && "dates",
    k.ambiguous_date + k.non_finite_number + k.text > 0 && "text",
  ].filter((x) => x !== false);
  return kinds.length > 1 ? list(kinds) : null;
}

function datasetStory(r: ProfileResponse): string {
  const of = (type: Column["type"]) => r.columns.filter((c) => c.type === type).length;
  const kinds = [
    of("numeric") && `${of("numeric")} of numbers`,
    of("date") && `${of("date")} of dates`,
    of("categorical") && `${of("categorical")} of text or labels`,
    of("empty") && `${of("empty")} with nothing in ${of("empty") === 1 ? "it" : "them"}`,
  ].filter((x) => typeof x === "string");
  const what =
    `This file holds ${count(r.n_rows, "row")} and ${count(r.n_columns, "column")}: ` +
    `${list(kinds)}.`;

  const repeats = r.duplicates.duplicate_rows;
  const invalid = r.columns.reduce((n, c) => n + c.invalid_count, 0);
  const look = [
    r.missing_cells > 0 && `${count(r.missing_cells, "cell")} with no value`,
    repeats > 0 && `${count(repeats, "row")} that ${repeats === 1 ? "repeats" : "repeat"} another`,
    invalid > 0 &&
      `${count(invalid, "cell")} that ${invalid === 1 ? "doesn't" : "don't"} fit the type you chose`,
  ].filter((x) => x !== false);

  const text = r.columns.filter((c) => c.type === "categorical");
  const mixed = text.filter((c) => mixture(c));
  const unclear = text.filter((c) => c.kind_counts.ambiguous_date > 0 && !mixture(c));
  const names = (columns: Column[]) =>
    columns.length > 2 ? `${columns.length} columns` : list(columns.map((c) => quoted(c.name)));
  const same = new Set(mixed.map(mixture)).size === 1;
  const odd = [
    mixed.length > 0 &&
      `${names(mixed)} ${mixed.length === 1 ? "mixes" : "mix"} ` +
        (same ? mixture(mixed[0]!) : "different kinds of value"),
    unclear.length > 0 &&
      `${names(unclear)} ${unclear.length === 1 ? "has" : "have"} dates like 01/02/2024, where ` +
        "you can't tell the day from the month",
  ].filter((x) => x !== false);

  const first = look.length > 0 && `Before you use it, look at the ${list(look)}.`;
  const second = odd.length > 0 && `${odd.join(", and ")}.`;
  if (!first && !second)
    return (
      `${what} Every cell has a value and no row repeats another. ` +
      "Whether the values are right is something this page can't check."
    );
  return [what, first, second].filter(Boolean).join(" ");
}

function cleanStory(r: CleanResponse): string {
  const log = r.recipe_log;
  if (log.length === 0)
    return "The cleaning changed nothing, because there are no steps yet. This is the file as you loaded it.";
  const did = (op: string) => log.some((s) => s.op === op);
  const lost = (...ops: string[]) =>
    log
      .filter((s) => ops.includes(s.op))
      .reduce((n, s) => n + Math.max(0, s.rows_before - s.rows_after), 0);
  const gone = r.n_rows_in - r.n_rows;

  if (r.n_rows === 0 && gone > 0) {
    const last = log.findLast((s) => s.rows_before > s.rows_after);
    return (
      `The cleaning took out every one of the ${count(gone, "row")}, so there is no data left.` +
      (last ? ` Step ${last.step} removed the last of them, so change that step first.` : "")
    );
  }

  const filled = log.reduce((n, s) => n + s.cells_changed, 0);
  const changes = [
    gone > 0 && `took out ${gone.toLocaleString("en")} of the ${count(r.n_rows_in, "row")}`,
    filled > 0 && `filled in ${count(filled, "missing cell")}`,
    did("select_columns")
      ? "kept only the columns you chose"
      : did("drop_columns") && "removed the columns you listed",
  ].filter((x) => x !== false);

  const invalid = r.columns.reduce((n, c) => n + c.invalid_count, 0);
  const left = [
    r.missing_cells > 0 &&
      `${count(r.missing_cells, "cell")} still ${r.missing_cells === 1 ? "has" : "have"} no value`,
    invalid > 0 &&
      `${count(invalid, "cell")} ${invalid === 1 ? "doesn't fit its" : "don't fit their"} column's type`,
  ].filter((x) => x !== false);
  const after = left.length > 0 ? `${list(left)}.` : "Every cell now has a value.";

  if (changes.length === 0) {
    const only = [
      did("sort") && "sorted the rows",
      did("rename_column") && "renamed columns",
      did("set_type") && "set how columns are read",
    ].filter((x) => x !== false);
    return (
      "The cleaning didn't change any values or take out any rows. " +
      (only.length > 0 ? `It only ${list(only)}. ` : "Its steps found nothing to do. ") +
      after
    );
  }

  const wide = log.some((s) => s.op === "drop_missing" && s.note.includes("missing or invalid"));
  const reasons = [
    { n: lost("drop_missing"), why: `had a missing${wide ? " or invalid" : ""} value` },
    { n: lost("drop_duplicates"), why: "repeated another row" },
    { n: lost("filter_range", "filter_categories"), why: "didn't pass your filter" },
  ].filter(({ n }) => n > 0);
  const because =
    reasons.length === 1
      ? `The ${gone === 1 ? "row" : "rows"} it took out ${reasons[0]!.why}.`
      : reasons.length > 1 &&
        `${list(reasons.map(({ n, why }) => `${n.toLocaleString("en")} ${why}`))}.`;
  return [
    `The cleaning ${list(changes)}.`,
    because,
    filled > 0
      ? "Nobody measured the values that were filled in, so they can shift your averages."
      : after,
  ]
    .filter(Boolean)
    .join(" ");
}

/** True for a column that goes up or down in equal steps, such as a row number. */
function isCounter(values: readonly number[] | undefined): boolean {
  if (!values || values.length < 3) return false;
  const step = values[1]! - values[0]!;
  const off = Math.abs(step) * 1e-9;
  return (
    step !== 0 && values.every((v, i) => i === 0 || Math.abs(v - values[i - 1]! - step) <= off)
  );
}

/** A link between neighbouring rows worth a warning: not tiny, and more than noise usually gives. */
const isLinked = (r1: number, pairs: number) => Math.abs(r1) >= Math.max(0.3, 2 / Math.sqrt(pairs));

function exploreStory(r: ExploreResponse): string {
  const known = r.columns
    .map((c, i) => ({ ...c, counter: r.scatter.k === 1 && isCounter(r.scatter.values[i]) }))
    .filter((c) => c.lag1 !== null);
  const linked = known
    .filter((c) => !c.counter && isLinked(c.lag1!, c.lag1_pairs))
    .sort((a, b) => Math.abs(b.lag1!) - Math.abs(a.lag1!))[0];

  let first: string;
  if (linked) {
    const up = linked.lag1! > 0;
    first =
      "Before you model this data, know that each row hints at the next one. In " +
      `${quoted(linked.name)}, a high value is usually followed by ${up ? "another high" : "a low"} ` +
      `one (r₁ = ${coefficient(linked.lag1!, 2)}), and many tests assume rows have nothing to do with each other.`;
  } else if (known.some((c) => !c.counter)) {
    first =
      "Before you model this data, know that no column here shows a clear link from one row to the next.";
  } else if (known.length > 0) {
    first =
      "Before you model this data, know that every column here just goes up or down in equal steps.";
  } else {
    first =
      "Before you model this data, get more of it: no column has enough different values, one row " +
      "after another, to tell whether rows depend on each other.";
  }

  const t = r.time;
  if (t && t.gaps_total > 0) {
    const days = t.gaps.map((g) => g.days);
    const weekends = t.median_interval_days === 1 && days.every((d) => d >= 2 && d <= 4);
    const longest = t.gaps_total === t.gaps.length ? Math.max(...days) : null;
    const size =
      longest === null
        ? ""
        : longest >= 1
          ? `, the longest ${count(Number(longest.toPrecision(3)), "day")}`
          : "";
    return `${first} The dates also have ${count(t.gaps_total, "gap")}${
      weekends ? ", which could just be weekends" : size
    }.`;
  }
  if (linked && !t)
    return `${first} That only matters if the order of the rows means something, such as time.`;
  const { n_complete: full } = r.scatter;
  if (full < r.n_rows)
    return (
      `${first} Only ${full.toLocaleString("en")} of the ${count(r.n_rows, "row")} ` +
      `${full === 1 ? "has" : "have"} a number in every column you chose.`
    );
  return t && t.median_interval_days !== null ? `${first} The dates have no gaps.` : first;
}

type Pair = CorrelationResponse["pairs"][number];
type Estimate = Pair["pearson"];

const isKnown = (e: Estimate) =>
  e.value !== null && e.interval_low !== null && e.interval_high !== null;
/** Its interval leaves out 0. */
const isClear = (e: Estimate) => isKnown(e) && e.interval_low! * e.interval_high! > 0;
const strongest = (pairs: Pair[], by: "pearson" | "spearman") =>
  [...pairs].sort((a, b) => Math.abs(b[by].value!) - Math.abs(a[by].value!))[0];
/** A correlation to `sig` figures, or as many as it takes not to read "1" when it isn't. */
function coefficient(v: number, sig = 3): string {
  while (sig < 15 && Math.abs(v) < 1 && Math.abs(Number(v.toPrecision(sig))) === 1) sig++;
  return num(v, sig);
}

function correlationStory(r: CorrelationResponse): string {
  const both = (p: Pair) =>
    `${quoted(r.columns[p.a]?.name ?? "")} and ${quoted(r.columns[p.b]?.name ?? "")}`;
  const level = percent(r.confidence);
  const between = (e: Estimate) =>
    `${coefficient(e.interval_low!)} to ${coefficient(e.interval_high!)}`;
  const together = (v: number) =>
    `when one is higher, the other tends to be ${v > 0 ? "higher too" : "lower"}`;
  const one = r.pairs.length === 1;

  const known = r.pairs.filter((p) => isKnown(p.pearson));
  if (known.length === 0)
    return (
      "There isn't enough here to tell which columns move together. Each pair needs at least 4 " +
      "rows with a number in both columns, and both columns have to change."
    );
  const top = strongest(known, "pearson")!;
  const clear = strongest(
    known.filter((p) => isClear(p.pearson)),
    "pearson",
  );
  if (!clear) {
    const ranked = strongest(
      r.pairs.filter((p) => isClear(p.spearman)),
      "spearman",
    );
    if (ranked)
      return (
        `${both(ranked)} move together in order, but not clearly along a straight line: ` +
        `${together(ranked.spearman.value!)} (Spearman r_s = ${coefficient(ranked.spearman.value!)}). ` +
        "Look at the scatter for a curve or a few far-off points."
      );
    return (
      (one
        ? `${both(top)} don't clearly move together. Their correlation is r = `
        : `None of these columns clearly move together. The closest pair is ${both(top)}, with r = `) +
      `${coefficient(top.pearson.value!)}, but the ${level} interval runs from ` +
      `${between(top.pearson)}. That includes 0, so there may be no straight-line link. ` +
      "Look at the scatter too, because r can be close to 0 when the points follow a curve."
    );
  }

  const e = clear.pearson;
  const v = e.value!;
  const how = one
    ? "move together"
    : clear === top
      ? "move together most"
      : "move together most clearly";
  if (Math.abs(v) === 1)
    return (
      `${both(clear)} ${how}: every point sits on one straight line (r = ${num(v)}). ` +
      "One may be worked out from the other. That still doesn't show which causes which."
    );
  const weak = Math.abs(v) < 0.3 ? ", though only weakly" : "";
  // Bonferroni: would the best of this many unlinked pairs often look this strong?
  const lucky = !one && e.p_value !== null && e.p_value * r.pairs.length > 1 - r.confidence;
  return (
    `${both(clear)} ${how}${weak}: ${together(v)} (r = ${coefficient(v)}). ` +
    (lucky
      ? `It's the best of ${r.pairs.length} pairs, though, and with that many one can look linked by luck.`
      : `The ${level} interval, ${between(e)}, leaves out 0, so luck is an unlikely reason if the ` +
        "rows don't affect each other.") +
    " It doesn't show that one causes the other."
  );
}

type Verdict = "below" | "kept" | "above";
const verdict = (coverage: number, low: number, high: number): Verdict =>
  coverage < low ? "below" : coverage > high ? "above" : "kept";

function correlationCoverageStory(r: CoverageResponse): string {
  const { pearson: p, spearman: s } = r;
  const promise = percent(r.confidence);
  const what =
    `A ${promise} interval contained the true correlation in ${share(p.coverage)} of ` +
    `${count(r.replications, "sample")}.`;
  const got = verdict(p.coverage, p.nominal_band_low, p.nominal_band_high);
  const why = {
    kept: `That's close enough to ${promise} for the difference to be luck.`,
    above: `That's more than the ${promise} it promises, so it is a little wider than it needs to be.`,
    below:
      `That's too far below the ${promise} it promises to be luck, so the interval is too narrow.` +
      (r.scenario === "t3"
        ? " This data has far more extreme points than the interval's formula allows for."
        : ""),
  }[got];
  if (!s) return `${what} ${why}`;
  const ranks = verdict(s.coverage, s.nominal_band_low, s.nominal_band_high);
  const other = {
    kept: got === "kept" ? "did as well" : "kept its promise",
    above: "came out a little too wide",
    below: "fell short",
  }[ranks];
  const flat =
    ranks === "below" && r.perfect_spearman > 0
      ? `, partly because ${count(r.perfect_spearman, "sample")} had a perfect order and got an interval with no width`
      : "";
  return `${what} ${why} The one for ranks (Spearman) ${other}, with ${share(s.coverage)}${flat}.`;
}

function olsStory(r: OlsResponse): string | null {
  const { fit } = r;
  const y = quoted(r.response.name);
  if (fit.r2 === null)
    return `There is nothing for the line to explain: ${y} is the same in every row.`;
  const one = r.predictors.length === 1;
  if (fit.perfect)
    return (
      `The line explains all of ${y}: every ${one ? "point sits" : "row fits"} exactly on it, apart from ` +
      "rounding. Real measurements almost never do that, so check that one column wasn't worked out from the other."
    );
  if (fit.r2_kind === "uncentred")
    return (
      `How much of ${y} the line explains isn't a fair percentage here, because the line was ` +
      "fitted without an intercept. Its R² compares the line with guessing 0 every time, which makes it " +
      "look better than it should. Tick “Fit an intercept” to get the usual R²."
    );

  const who = one ? "The line explains" : `Your ${r.predictors.length} columns together explain`;
  const much =
    fit.r2 < 0.01 ? "less than 1%" : fit.r2 > 0.995 ? "more than 99%" : `about ${percent(fit.r2)}`;
  const first = `${who} ${much} of the ups and downs in ${y}.`;

  const spread = r.tests.find((t) => t.id === "breusch_pagan");
  const uneven = !!spread && (spread.p_below != null || (spread.p_value ?? 1) < 0.05);
  const slope = r.coefficients[r.intercept ? 1 : 0];
  const known = r.robust.filter((type) =>
    r.coefficients.every((c) => c.robust.some((h) => h.type === type && h.se !== null)),
  );
  const robust = known.includes("HC3") ? "HC3" : known.at(-1);
  const bars = (uneven && slope?.robust.find((h) => h.type === robust)) || slope;

  let second = "";
  if (one && slope && slope.estimate !== null) {
    const [low, high] = [bars?.interval_low ?? null, bars?.interval_high ?? null];
    second =
      low !== null && high !== null && low <= 0 && high >= 0
        ? ` The slope's ${percent(r.confidence)} interval, ${amount(low)} to ${amount(high)}, ` +
          "includes 0, so there may be no straight-line link."
        : ` On average, 1 more in ${quoted(slope.name)} goes with ${amount(Math.abs(slope.estimate))} ` +
          `${slope.estimate < 0 ? "less" : "more"} in ${y}.`;
  } else if (!one && fit.f_p !== null && fit.f_p > 1 - r.confidence) {
    second = ` Columns with no link to ${y} could explain that much by luck.`;
  }
  const third = !uneven
    ? ""
    : ` The points scatter unevenly around ${one ? "it" : "the fit"}, so ` +
      (robust
        ? `read the robust error bars (${robust}) instead of the usual ones.`
        : "the usual error bars can be wrong.");
  return first + second + third + caution(r);
}

/** What a good fit doesn't show, starting with what this run's own diagnostics say. */
function caution(r: OlsResponse): string {
  const top = r.cooks.reduce<OlsResponse["cooks"][number] | null>(
    (a, b) => (a && a.distance >= b.distance ? a : b),
    null,
  );
  // Above 1 is the usual rule of thumb for a row that decides the fit by itself.
  if (top && top.distance > 1)
    return ` One row (${top.row} in the file) moves this fit a lot, so check it.`;
  const dw = r.durbin_watson?.statistic;
  if (dw != null && dw < 1)
    return " Neighbouring rows miss in the same direction, so even series with no link could fit this well.";
  return " A good fit doesn't show what causes what.";
}

function olsCoverageStory(r: OlsCoverageResponse): string | null {
  const [low, high] = [r.nominal_band_low, r.nominal_band_high];
  const usual = r.counts.find((c) => c.method === "classical");
  const best = r.counts.find((c) => c.method === "HC3");
  if (!usual || !best) return null;
  const promise = percent(r.confidence);
  const hit = `their ${promise} intervals contained the true slope in ${share(usual.coverage)} of samples.`;
  const got = verdict(usual.coverage, low, high);

  if (r.scenario === "equal") {
    if (got !== "kept")
      return (
        `The usual error bars came out a little off in this run: ${hit} Here their formula is ` +
        "exact, so that is bad luck, about 1 run in 1,000. Try another seed."
      );
    const short = r.counts.filter(
      (c) => c.method !== "classical" && verdict(c.coverage, low, high) === "below",
    );
    return (
      `You can trust the usual error bars here: ${hit} The scatter is the same everywhere, which ` +
      "is what their formula assumes." +
      (short.length > 0
        ? ` The robust ${list(short.map((c) => c.method))} fell short, because they need many rows to work well.`
        : "")
    );
  }

  const cause = "The scatter grows with x, and their formula assumes it is the same everywhere.";
  if (got === "kept")
    return (
      `This run can't show whether to trust the usual error bars: ${hit} That is close enough to ${promise} ` +
      "to be luck. But the scatter grows with x, which their formula doesn't allow for, so try more samples or another seed."
    );
  const robust = verdict(best.coverage, low, high);
  const hc3 =
    robust === "kept"
      ? `The robust ones (HC3) kept their promise, with ${share(best.coverage)}.`
      : robust === "above"
        ? `The robust ones (HC3) were a little too wide, with ${share(best.coverage)}.`
        : best.coverage > usual.coverage
          ? `The robust ones (HC3) did better, with ${share(best.coverage)}, but still fell short.`
          : `The robust ones (HC3) did no better, with ${share(best.coverage)}.`;
  return got === "below"
    ? `You can't trust the usual error bars here: ${hit} ${cause} ${hc3}`
    : `The usual error bars are wider than they need to be here: ${hit} ${cause} ${hc3}`;
}

export const quantData: Answers = {
  "quant.dataset_profile": datasetStory,
  "quant.data.clean": cleanStory,
  "quant.data.explore": exploreStory,
  "quant.stats.correlation": correlationStory,
  "quant.stats.correlation.coverage": correlationCoverageStory,
  "quant.stats.ols": olsStory,
  "quant.stats.ols.coverage": olsCoverageStory,
};
