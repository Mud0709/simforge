/** The lessons of the Quant lab. Their steps work on the built-in samples and on invented series. */
import type {
  BacktestResponse,
  CleanResponse,
  CorrelationResponse,
  CoverageResponse,
  ExploreResponse,
  ForecastCoverageResponse,
  ForecastResponse,
  OlsCoverageResponse,
  OlsResponse,
  OverfitResponse,
  ProfileResponse,
  SeriesResponse,
  SharpeCoverageResponse,
  WalkForwardResponse,
} from "@/lib/api/client";
import { say } from "./say";
import type { LessonPlan } from "./types";

const percent = (share: number) => `${say(100 * share)}%`;
/** A gain or a loss, with the word for it. */
const made = (total: number) =>
  total < 0 ? `loses ${percent(-total)}` : `makes ${percent(total)}`;

/** The average length of the ranges the page draws. */
const length = (track: { low: number[]; high: number[] } | undefined) =>
  track ? track.high.reduce((sum, h, i) => sum + h - track.low[i]!, 0) / track.low.length : 0;

export const DATASETS_LESSON: LessonPlan<ProfileResponse> = {
  offer: "See how a computer reads a messy table, and what can go wrong, in 2 short steps.",
  steps: [
    {
      title: "Numbers or words",
      settings: {},
      say: "This is a survey that people filled in by hand. A column of numbers has an average, a column of words doesn’t. The page reads income_gbp as words, because some of its cells aren’t plain numbers.",
      ask: "Say that incomes are numbers: set income_gbp to numeric.",
      change: "income",
      to: "numeric",
      reply: (r) => {
        const c = r.columns[3]!;
        return `Now ${c.valid_count} incomes count, and ${c.invalid_count} are marked as invalid: “1,200” (twice) has a comma in it, and “unknown” is a word. The page counts them, but it doesn’t guess what they mean.`;
      },
    },
    {
      title: "No answer",
      settings: {},
      say: "In 7 cells there is no answer. Some are empty, in others somebody wrote NA, for “not available”. The markers are the words that the page takes as no answer.",
      ask: "Take NA out of the missing-value markers.",
      change: "markers",
      to: "N/A, NaN, None, null",
      reply: (r) =>
        `Only ${r.missing_cells} cells count as missing now, because NA is a word like any other. So age holds words too, and it has lost its average. Look at how your data writes “no answer” before you trust a result.`,
    },
  ],
};

const DROP_REPEATS = { op: "drop_duplicates" };
const FILL_AGE = (value: string) => [DROP_REPEATS, { op: "fill_missing", column: "age", value }];

const age = (r: CleanResponse) => r.columns.find((c) => c.name === "age")?.numeric?.mean ?? NaN;

export const CLEAN_LESSON: LessonPlan<CleanResponse> = {
  offer: "Clean a messy survey and see what each choice costs you, in 3 short steps.",
  steps: [
    {
      title: "The same person twice",
      settings: { recipe: "[]" },
      say: "Ten rows, but respondent 003 is there twice. Every average counts that person double.",
      ask: "Press Add step with “Drop duplicate rows”, then Apply recipe.",
      change: "recipe",
      to: JSON.stringify([DROP_REPEATS]),
      reply: (r) =>
        `${r.n_rows} rows are left, and the mean age goes from 38.3 to ${say(age(r))}. The file itself hasn’t changed: the steps run on a copy.`,
    },
    {
      title: "Throw away or keep?",
      settings: { recipe: JSON.stringify([DROP_REPEATS]) },
      say: "Some cells are still empty. The easy way out is to drop every row that has one.",
      ask: "Choose “Drop rows with missing values” as the new step, add it and apply.",
      change: "recipe",
      to: JSON.stringify([
        DROP_REPEATS,
        { op: "drop_missing", columns: [], include_invalid: true },
      ]),
      reply: (r) =>
        `Only ${r.n_rows} of 9 people are left. Somebody who didn’t give a rating also lost their age and income. You could drop only the rows with a gap in the column you need.`,
    },
    {
      title: "Fill a gap",
      settings: { recipe: JSON.stringify(FILL_AGE("0")) },
      say: "Here the 3 missing ages were filled with 0. All 9 people are still there, but the mean age has dropped from 39.8 to 26.6. Nobody in this survey is 0 years old.",
      ask: "Fill them with 40 instead: change the value of step 2.",
      change: "recipe",
      to: JSON.stringify(FILL_AGE("40")),
      reply: (r) =>
        `The mean is ${say(age(r))}, about what it was. It looks right, but it isn’t an answer that anybody gave. If you fill gaps, say so.`,
    },
  ],
};

export const EXPLORE_LESSON: LessonPlan<ExploreResponse> = {
  offer: "Look at data before you calculate anything with it, in 3 short steps.",
  steps: [
    {
      title: "Look first",
      settings: { data: "lab_measurements" },
      say: "Somebody timed the swing of pendulums of different lengths. Each dot is one trial. Longer pendulums take longer, but the dots don’t lie on a straight line: they bend a little. A table of averages wouldn’t show you that.",
      ask: "Now look at prices: choose “Random-walk prices” under Data.",
      change: "data",
      to: "random_walk_prices",
      reply:
        "Here there is one value for each day, so the graph is a line over time. Each day starts where the day before ended.",
    },
    {
      title: "Does yesterday tell you about today?",
      settings: { data: "random_walk_prices" },
      say: "The page compares each day with the day before. The result is the lag-1 autocorrelation. Near 1, neighbouring days are alike. Near 0, yesterday tells you nothing. This price has 0.983.",
      ask: "Choose “AR(1) series” under Data. Is it higher or lower?",
      change: "data",
      to: "ar1_series",
      reply: (r) =>
        `Lower: ${say(r.columns[0]?.lag1 ?? NaN)}. The line jumps more from day to day, but yesterday still tells you something.`,
    },
    {
      title: "Days that aren’t there",
      settings: { data: "ar1_series" },
      say: "This series has a value for every day. Real tables often don’t, and a line drawn across a gap hides it.",
      ask: "Choose “Prices with momentum” and look for shaded strips.",
      change: "data",
      to: "momentum_prices",
      reply: (r) =>
        `There are ${r.time?.gaps_total} gaps. They are the weekends: Friday is followed by Monday, as in a real market. Drag over the graph to see them up close.`,
    },
  ],
};

const lengthAndPeriod = (r: CorrelationResponse) => r.pairs[r.pairs.length - 1]!.pearson;

export const CORRELATION_LESSON: LessonPlan<CorrelationResponse> = {
  offer: "Find out what a correlation says, and what it doesn’t, in 2 short steps.",
  steps: [
    {
      title: "One number for two columns",
      settings: { data: "lab_measurements" },
      say: "r says how close the dots of two columns are to a straight line. It is 1 on a rising line, −1 on a falling one, and near 0 without a straight-line link. For the length of a pendulum and the time of its swing, r is 0.995.",
      ask: "Choose “Line with unequal spread” under Data. Is r lower?",
      change: "data",
      to: "unequal_spread",
      reply: (r) =>
        `A little: ${say(r.pairs[0]!.pearson.value ?? NaN)}. Now press Show scatter. The dots spread out more and more to the right, and r doesn’t tell you that.`,
    },
    {
      title: "Linked isn’t caused",
      settings: { data: "lab_measurements" },
      say: "Look at trial and period_s: r is 0.967. But the number of a trial can’t slow a pendulum down. The long pendulums were simply timed last. When two columns move together, a third one may be behind both.",
      ask: "How sure are these numbers? Set the confidence level to 99%.",
      change: "confidence",
      to: "0.99",
      reply: (r) => {
        const p = lengthAndPeriod(r);
        return `r itself stays the same. But for length and period, the range that should hold the true value now starts at ${say(p.interval_low ?? NaN)} instead of 0.981. To be surer, you have to allow a wider range.`;
      },
    },
  ],
};

export const CORRELATION_COVERAGE_LESSON: LessonPlan<CoverageResponse> = {
  offer: "Check whether a “95% sure” range keeps its promise, in 3 short steps.",
  steps: [
    {
      title: "What 95% promises",
      settings: {},
      say: "The page invents 5000 samples from a world where {ρ} is 0.5. From each it works out a range that should contain 0.5. “95%” promises that this works 19 times out of 20. Here it worked in 94.6% of them.",
      ask: "Now make very large and very small values more common: choose the heavy tails.",
      change: "scenario",
      to: "t3",
      reply: (r) =>
        `Only ${percent(r.pearson.coverage)} are right. The formula counts on normal data. If yours isn’t, the page still prints “95%”, and nothing in a single result warns you.`,
    },
    {
      title: "More data",
      settings: {},
      say: "Each line in the picture is the range from one sample. With 20 pairs they are long: 0.67 on average. That doesn’t tell you much about {ρ}.",
      ask: "Give each sample more data: set {n} to 1000.",
      change: "n",
      to: "1000",
      reply: (r) =>
        `Now they are ${say(length(r.first_intervals[0]))} long. Still ${percent(r.pearson.coverage)} of them are right. More data doesn’t make the promise truer, it makes the answer sharper.`,
    },
    {
      title: "Being surer",
      settings: {},
      say: "You can’t get the 5% of wrong ranges to zero, but you can ask for fewer.",
      ask: "Set the confidence level to 99%.",
      change: "confidence",
      to: "0.99",
      reply: (r) =>
        `${percent(r.pearson.coverage)} are right now, but the ranges have grown from 0.67 to ${say(length(r.first_intervals[0]))}. A range that is nearly always right says less.`,
    },
  ],
};

const slope = (r: OlsResponse) => r.coefficients[r.coefficients.length - 1]!;

export const REGRESSION_LESSON: LessonPlan<OlsResponse> = {
  offer: "Draw a line through dots and learn what it can tell you, in 3 short steps.",
  steps: [
    {
      title: "The best line",
      settings: {},
      say: "Each dot is one row of the table. The page finds the line that is closest to all of them. Its slope is 2.07: when x goes up by 1, {y} goes up by about 2.07.",
      ask: "The line starts at 0.879. Make it start at 0: untick “Fit an intercept”.",
      change: "intercept",
      to: "no",
      reply: (r) =>
        `The line has to pass through 0 now, so it tilts: the slope becomes ${say(slope(r).estimate ?? NaN)}. Do this only if you know that {y} must be 0 when x is 0.`,
    },
    {
      title: "How sure is the slope?",
      settings: {},
      say: "Other dots would have given a slightly different line. So the slope comes with a range: 1.99 to 2.15, at 95%.",
      ask: "Set the confidence level to 99%.",
      change: "confidence",
      to: "0.99",
      reply: (r) =>
        `The line is the same, but the range is now ${say(slope(r).interval_low ?? NaN)} to ${say(slope(r).interval_high ?? NaN)}. Look at the dots, though: they spread out to the right. This range doesn’t allow for that. HC3, in the full results, does.`,
    },
    {
      title: "A high score can fool you",
      settings: {},
      say: "R² says how much of the ups and downs of {y} the line explains. 1 would be all of it. Here it is 0.928.",
      ask: "Choose “Lab measurements” under Data. Does a higher R² mean that a line is right?",
      change: "data",
      to: "lab_measurements",
      reply: (r) =>
        `R² is ${say(r.fit.r2 ?? NaN)}, nearly perfect. But open Residuals: the dots are below the line at both ends and above it in the middle. They follow a curve. For a pendulum, the time goes with the square root of the length.`,
    },
  ],
};

const caught = (r: OlsCoverageResponse, method: string) =>
  percent(r.counts.find((c) => c.method === method)?.coverage ?? NaN);

export const REGRESSION_COVERAGE_LESSON: LessonPlan<OlsCoverageResponse> = {
  offer: "See when the error bars of a line can’t be trusted, in 2 short steps.",
  steps: [
    {
      title: "A broken promise",
      settings: {},
      say: "The page invents 5000 samples around a line with slope 2, and checks whether each 95% range contains 2. The dots spread out as x grows, and the usual (classical) ranges don’t expect that. Only 70.6% of them are right.",
      ask: "Let the dots scatter evenly: choose equal everywhere.",
      change: "scenario",
      to: "equal",
      reply: (r) =>
        `Now ${caught(r, "classical")} are right. The formula was never wrong. It was used where its assumption didn’t hold.`,
    },
    {
      title: "Does more data help?",
      settings: {},
      say: "Back to the dots that spread out. HC3 is a way to work out the range that allows for them. With 30 rows it is right 90.3% of the time, the usual one 70.6%.",
      ask: "Set {n} to 500. Which of the two gets to 95%?",
      change: "n",
      to: "500",
      reply: (r) =>
        `HC3 is close now, with ${caught(r, "HC3")}. The usual range is still at ${caught(r, "classical")}. More data doesn’t repair a wrong assumption.`,
    },
  ],
};

export const SERIES_LESSON: LessonPlan<SeriesResponse> = {
  offer: "Tell a price that wanders from one that comes back, in 3 short steps.",
  steps: [
    {
      title: "A price that wanders",
      settings: { data: "random_walk_prices" },
      say: "Every day this price takes a random step up or down from where it was. You can see trends in it, but nothing made them: they are luck. Economists call it a random walk.",
      ask: "Look at the steps instead of the price: set Transform to difference.",
      change: "transform",
      to: "difference",
      reply: (r) =>
        `The trends are gone. The steps jump around 0, and one step has almost no link with the next: ${say(r.autocorrelation?.acf[0] ?? NaN)}, where 1 would be a perfect link. The past doesn’t say where this price goes next.`,
    },
    {
      title: "Does it come back?",
      settings: { data: "random_walk_prices" },
      say: "This price has no level of its own. If it rises by 10, it has no reason to fall back.",
      ask: "Choose “AR(1) series” under Data. What is different?",
      change: "data",
      to: "ar1_series",
      reply: (r) =>
        `This one keeps coming back to its average, ${say(r.summary.mean)}. A series like that is called stationary. Its average means something, and for the random walk it doesn’t.`,
    },
    {
      title: "Trend and season",
      settings: { data: "mauna_loa_co2", period: "none" },
      say: "This is real: CO₂ in the air on a mountain in Hawaii, every month since 1959. It climbs, and it also goes up and down once a year.",
      ask: "Take the two apart: set the seasonal period to 12 months.",
      change: "period",
      to: "12",
      meets: (_, r) => r.settings.period === 12,
      reply:
        "Open Trend and season. The trend climbs year after year. The season swings by about 6 ppm every year, because plants in the north take up CO₂ in summer and give it back in winter.",
    },
  ],
};

const error = (r: ForecastResponse, method: string) =>
  say(r.evaluation?.scores.find((s) => s.method === method)?.mae ?? NaN);

export const FORECAST_LESSON: LessonPlan<ForecastResponse> = {
  offer: "Forecast the CO₂ in the air, and check who does it best, in 2 short steps.",
  steps: [
    {
      title: "Beat the lazy guess",
      settings: {},
      say: "To test a method, the page hides the end of the data and lets it guess, 20 times over. Repeating the last value (naive) is wrong by 2.8 ppm on average. The AR method learns the yearly pattern and is wrong by only 0.482.",
      ask: "Choose “Random-walk prices” under Data. Does AR still win?",
      change: "data",
      to: "random_walk_prices",
      reply: (r) =>
        `No: AR is wrong by ${error(r, "ar")}, and repeating the last price by ${error(r, "naive")}. In a random walk there is no pattern to learn. Always compare a clever method with a lazy one.`,
    },
    {
      title: "Further ahead",
      settings: {},
      say: "A forecast is a range, not a number. The lighter band is where AR expects the CO₂ to be, 95% of the time. Next month it is 1.52 ppm wide, in 10 months 2.28.",
      ask: "Look 5 years ahead: set {h} to 60.",
      change: "horizon",
      to: "60",
      reply: (r) => {
        const band = r.forecasts
          .find((f) => f.method === "ar")
          ?.intervals.find((i) => i.level > 0.9);
        const width = band ? band.upper[59]! - band.lower[59]! : NaN;
        return `The band is ${say(width)} ppm wide by then. The further you look, the less you know, and a good forecast admits it.`;
      },
    },
  ],
};

const seen = (r: ForecastCoverageResponse, row: string) =>
  percent(r.rows.find((x) => x.row === row)?.coverage ?? NaN);

export const FORECAST_COVERAGE_LESSON: LessonPlan<ForecastCoverageResponse> = {
  offer: "Check whether forecasts are as sure as they claim, in 2 short steps.",
  steps: [
    {
      title: "Known or guessed?",
      settings: { scenario: "ar1", n: "20", horizon: "10" },
      say: "The page invents a series, forecasts 10 steps ahead and then looks at what happens, 5000 times. If the method knows how the series really works, its 95% ranges are right 95.2% of the time. If it has to work that out from 20 values, only 85.2%.",
      ask: "Give it a longer past: set {n} to 1000.",
      change: "n",
      to: "1000",
      reply: (r) =>
        `Now it is right ${seen(r, "ar1_fitted")} of the time. With a short past, the ranges are too narrow: they leave out that the method itself may be a bit wrong.`,
    },
    {
      title: "A promise of 80%",
      settings: {},
      say: "Here the series is a random walk, and the forecast is the last value. The method only has to guess how big the steps are, so it does better: 94% of its 95% ranges are right, even with 30 values.",
      ask: "Set the level to 80%.",
      change: "level",
      to: "0.8",
      reply: (r) =>
        `${seen(r, "naive")} are right, and the ranges are shorter. 80% isn’t a worse forecast. It is the same forecast with a smaller promise.`,
    },
  ],
};

export const BACKTEST_LESSON: LessonPlan<BacktestResponse> = {
  offer: "Test a trading rule on old prices, and see how it can fool you, in 4 short steps.",
  steps: [
    {
      title: "A simple rule",
      settings: {},
      say: "The rule: if the price is higher than 20 days ago, own it. If not, own nothing. That is called momentum. On these prices it makes 140%, while just holding loses 14.9%.",
      ask: "These prices were invented to have trends. Choose “Random-walk prices”, which have none.",
      change: "data",
      to: "random_walk_prices",
      reply: (r) =>
        `The rule ${made(r.strategy.total_return)}, which looks good. But just holding ${made(r.benchmark.total_return)}. Without that comparison you would think that the rule works.`,
    },
    {
      title: "Every trade costs",
      settings: {},
      say: "Each time the rule buys or sells, it pays 10 basis points. That is 0.1% of the trade. It traded 52 times.",
      ask: "Make trading dearer: set the cost to 50.",
      change: "cost",
      to: "50",
      reply: (r) =>
        `Now the rule ${made(r.strategy.total_return)} instead of 140%. Its choices are exactly the same. Only the bill is bigger.`,
    },
    {
      title: "A nervous rule",
      settings: {},
      say: "{L} is how far back the rule looks. With 20 days it follows the slow moves and ignores most of the noise.",
      ask: "Let it look at yesterday only: set {L} to 1.",
      change: "a",
      to: "1",
      reply: (r) =>
        `It trades ${r.strategy.trades} times and ${made(r.strategy.total_return)}. It reacts to every wiggle and pays for each one.`,
    },
    {
      title: "Real prices",
      settings: {},
      say: "So far the prices were invented. The price of Brent oil is real, with one value for each month since 1988.",
      ask: "Choose the Brent oil price under Data. Here {L} means 20 months.",
      change: "data",
      to: "brent_oil",
      reply: (r) =>
        `The rule ${made(r.strategy.total_return)} in 36 years, and holding ${made(r.benchmark.total_return)}. A rule that does well on prices made for it can do badly on real ones. None of this is advice about money.`,
    },
  ],
};

export const OUT_OF_SAMPLE_LESSON: LessonPlan<WalkForwardResponse> = {
  offer: "Test a rule on prices that it has never seen, in 2 short steps.",
  steps: [
    {
      title: "Choose, then test",
      settings: {},
      say: "The page tries 5 values of {L} on 250 days and keeps the best. Then it uses that one for the next 125 days, which played no part in the choice, and starts again. Over all the new days the Sharpe ratio, the return for each unit of risk, is 3.04.",
      ask: "Choose “Random-walk prices” under Data, where there is nothing to find.",
      change: "data",
      to: "random_walk_prices",
      reply: (r) => {
        const [low, high] = r.uncertainty!.lo_interval!;
        return `The Sharpe ratio is ${say(r.out_of_sample.sharpe ?? NaN)}, which sounds fine. But holding has ${say(r.benchmark.sharpe ?? NaN)}, and the 95% range goes from ${say(low)} to ${say(high)}. It contains 0, so this can be luck.`;
      },
    },
    {
      title: "An old choice",
      settings: {},
      say: "Prices don’t behave the same way for ever. In the second round here, the best {L} of the past did badly on the new days: a Sharpe ratio of 4.48 turned into −1.83.",
      ask: "Let it stick to each choice for longer: set the test window to 250.",
      change: "test",
      to: "250",
      reply: (r) =>
        `The Sharpe ratio on new days drops from 3.04 to ${say(r.out_of_sample.sharpe ?? NaN)}. Here it helps to choose again more often.`,
    },
  ],
};

const below0 = (r: SharpeCoverageResponse) => r.first_intervals[0]!.low.filter((x) => x < 0).length;

export const SHARPE_COVERAGE_LESSON: LessonPlan<SharpeCoverageResponse> = {
  offer: "Find out how little one good year proves, in 2 short steps.",
  steps: [
    {
      title: "One year isn’t much",
      settings: {},
      say: "The page invents 1000 traders who are really good: a Sharpe ratio of 0.1 a day, about 1.6 a year. It gives each one 250 days, a year of trading. Of the first 100 ranges in the picture, 63 reach below 0. For those traders you couldn’t rule out that they were just lucky.",
      ask: "Give them 8 years: set {n} to 2000.",
      change: "n",
      to: "2000",
      reply: (r) =>
        `Now ${below0(r) === 0 ? "none" : below0(r)} of the 100 ranges ${below0(r) === 1 ? "reaches" : "reach"} below 0. It takes years to tell skill from luck, even when the skill is real.`,
    },
    {
      title: "Days that go together",
      settings: {},
      say: "The formulas treat every day as a fresh start, and 94.5% of the ranges are right. In real markets, a good day can make the next good day more likely.",
      ask: "Choose the autocorrelated returns.",
      change: "scenario",
      to: "ar1",
      reply: (r) =>
        `Only ${percent(r.rows[0]!.coverage)} are right now. When days go together, 250 days hold less news than they seem to, and the ranges are too short.`,
    },
  ],
};

const beaten = (r: OverfitResponse) => percent(r.null.exceed / r.null.reps);

export const OVERFITTING_LESSON: LessonPlan<OverfitResponse> = {
  offer: "See how to find a “great” rule in pure noise, in 2 short steps.",
  steps: [
    {
      title: "The best of many",
      settings: { kind: "momentum", a: "20" },
      say: "These prices are a random walk: there is nothing to find. With a lookback of 20 days, the rule gets a Sharpe ratio of 1.65. To see what that is worth, the page shuffles the days 200 times. In 20% of the shuffles the rule does as well or better.",
      ask: "Try 20 lookbacks and keep the best: enter 1, 2, 3 and so on up to 20.",
      change: "a",
      to: Array.from({ length: 20 }, (_, i) => i + 1).join(", "),
      reply: (r) =>
        `The best is still ${say(r.best?.in_sample_sharpe ?? NaN)}. But now ${beaten(r)} of the shuffles do as well, because they get 20 tries too. The more you try, the better the winner looks, and the less it means.`,
    },
    {
      title: "Something real",
      settings: { kind: "momentum" },
      say: "With 7 lookbacks on the random walk, the best gets 0.982, and 83% of the shuffles do as well or better. That is what noise looks like.",
      ask: "Choose “Prices with momentum” under Data. They really have trends.",
      change: "data",
      to: "momentum_prices",
      reply: (r) =>
        `The best gets ${say(r.best?.in_sample_sharpe ?? NaN)}, and ${r.null.exceed === 0 ? "not one" : r.null.exceed} of the ${r.null.reps} shuffles does as well. Shuffling destroys the trends, so here the rule had found something.`,
    },
  ],
};
