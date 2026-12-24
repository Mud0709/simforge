/** Lessons of the Economics lab. */
import type {
  AdAsResponse,
  ImpulseResponse,
  MonteCarloResponse,
  MultiplierResponse,
  Nk3Response,
  SchoolsResponse,
  SensitivityResponse,
  SolowResponse,
} from "@/lib/api/client";
import { num } from "@/lib/workspace/answers/words";
import type { LessonPlan } from "./types";

const highest = (values: readonly number[]) => Math.max(...values);
const lowest = (values: readonly number[]) => Math.min(...values);
/** What is left of the size of a number: "falls by 3.33". */
const size = (v: number) => num(Math.abs(v));

export const MULTIPLIER_LESSON: LessonPlan<MultiplierResponse> = {
  offer: "See how spending 10 can add more than 20 to a country’s income, in 4 short steps.",
  steps: [
    {
      title: "Spending makes more spending",
      settings: {},
      say:
        "In period 5 the government starts to spend 10 more. Somebody earns that money and spends " +
        "part of it. Somebody else earns that part, and so on. In the end output is 21.7 higher, " +
        "not 10.",
      ask: "People spend 0.8 of each extra 1 they keep after tax. Set {c} to 0.9.",
      change: "mpc",
      to: "0.9",
      reply: (r) =>
        `Now output ends ${num(r.summary.long_run_deviation!)} higher. More of the money is passed ` +
        "on each time.",
    },
    {
      title: "Where the money goes",
      settings: {},
      say:
        "Each round is smaller than the one before, because money leaks out. Some goes to tax, some " +
        "is saved, and some buys things from abroad. Of the first 10, only 5.4 is spent again here.",
      ask: "Let people buy more from abroad: set {m} to 0.3.",
      change: "import_propensity",
      to: "0.3",
      reply: (r) =>
        `Output ends only ${num(r.summary.long_run_deviation!)} higher. More of each round now goes ` +
        "to firms in other countries.",
    },
    {
      title: "One number for all rounds",
      settings: {},
      say:
        "All the rounds together make the multiplier: 1 ÷ (1 − {c}(1 − {τ}) + {m}). Here it is " +
        "2.17, so spending 10 more gives 21.7.",
      ask: "Take the income tax away: set {τ} to 0.",
      change: "tax_rate",
      to: "0",
      reply: (r) =>
        `The multiplier is now ${num(r.summary.multiplier)}. Without a tax, more is left to spend ` +
        "in every round.",
    },
    {
      title: "Cut tax instead",
      settings: { "shock1-kind": "lump_sum_tax", "shock1-size": "-10" },
      say:
        "Now the government spends nothing extra, but takes 10 less in tax. Output ends 17.4 " +
        "higher, not 21.7, because people save part of a tax cut before anyone spends it.",
      ask: "Make it a cut for one period only: set {ρ} to 0.",
      change: "shock1-persistence",
      to: "0",
      reply: (r) =>
        `Output goes up by at most ${num(highest(r.deviation))} and then falls back to where it was. ` +
        "It only stays higher while the extra money keeps coming.",
    },
  ],
};

export const AD_AS_LESSON: LessonPlan<AdAsResponse> = {
  offer: "See what extra money does to output and prices as time passes, in 4 short steps.",
  steps: [
    {
      title: "More money to spend",
      settings: {},
      say:
        "In period 5 the central bank puts more money into the economy. People buy more, so demand " +
        "moves right. Output jumps to about 3.33% above normal, and prices start to rise.",
      ask: "Now take money out: set the size to −5.",
      change: "shock1-size",
      to: "-5",
      reply: (r) =>
        `Everything turns round. Output drops to about ${size(r.summary.impact_output_gap)}% below ` +
        "normal, a recession, and prices fall.",
    },
    {
      title: "It doesn’t last",
      settings: {},
      say:
        "Look at output again: it goes back to normal, while prices stay 5% higher. When firms make " +
        "more than normal, wages and costs rise, until the extra demand is gone.",
      ask: "Add twice as much money: set the size to 10. Does output stay up now?",
      change: "shock1-size",
      to: "10",
      reply: (r) =>
        `No. It starts higher, at ${num(r.summary.impact_output_gap)}%, and goes back to normal all ` +
        `the same. Prices end ${num(r.summary.long_run_price_change!)}% higher. In this model, more ` +
        "money only means higher prices in the end.",
    },
    {
      title: "Slow prices",
      settings: {},
      say:
        "How long the boom lasts depends on {κ}: how fast prices react. Here half of it is gone " +
        "after 1.71 periods.",
      ask: "Make prices slow: set {κ} to 0.1.",
      change: "kappa",
      to: "0.1",
      reply: (r) =>
        `Now it takes ${num(r.summary.adjustment_half_life!)} periods. While prices haven’t caught ` +
        "up, extra demand really does raise output.",
    },
    {
      title: "Both at once",
      settings: {
        "shock1-kind": "cost_push",
        "shock1-size": "5",
        "shock1-persistence": "0.5",
      },
      say:
        "Oil gets dearer, so it costs firms more to make things. Prices rise, and output falls to " +
        "3.89% below normal. High prices and low output together are called stagflation.",
      ask: "Make the trouble last longer: set {ρ} to 0.9.",
      change: "shock1-persistence",
      to: "0.9",
      reply: (r) =>
        `Output now falls as far as ${size(lowest(r.output_gap))}% below normal, and it takes much ` +
        "longer to come back.",
    },
  ],
};

export const SOLOW_LESSON: LessonPlan<SolowResponse> = {
  offer: "See why some countries grow faster and what saving can do, in 4 short steps.",
  steps: [
    {
      title: "Catching up",
      settings: { new_savings_rate: "0.2" },
      say:
        "Every year this country saves part of what it makes and buys new machines, while some old " +
        "ones wear out. It starts with half of the machines it will end up with. In year 1 output " +
        "per worker grows by 3.46%, faster than the 2% it slows down to.",
      ask: "Start much poorer: set initial capital to 0.1.",
      change: "initial_capital_ratio",
      to: "0.1",
      reply: (r) =>
        `Now it grows by ${num(100 * r.baseline.output_per_worker_growth[0]!)}% in year 1. When you ` +
        "have few machines, one more helps a lot. That is how a poor country can catch up.",
    },
    {
      title: "Save more",
      settings: { new_savings_rate: "0.2" },
      say: "This country saves 20% of what it makes, year after year. The rest is consumed.",
      ask: "From year 20 on, let it save 30%: set {s₁} to 0.3. Are people better off?",
      change: "new_savings_rate",
      to: "0.3",
      reply: (r) =>
        "Not at first. In year 20 they consume less, because more is saved. The new machines make " +
        `up for it from year ${overtakes(r)} on.`,
    },
    {
      title: "Too much of a good thing",
      settings: {},
      say:
        "Saving 30% ends with consumption of 1.23, against 1.18 for saving 20%. So is more saving " +
        "always better?",
      ask: "Set {s₁} to 0.5.",
      change: "new_savings_rate",
      to: "0.5",
      reply: (r) =>
        `No, it ends at only ${num(r.scenario_steady_state.consumption)}. So many machines wear out ` +
        "each year that replacing them eats up the extra output. Saving " +
        `${num(100 * r.golden_rule.savings_rate)}% gives the most: the golden rule.`,
    },
    {
      title: "What keeps growth going",
      settings: {},
      say:
        "Saving lifts output for a while. But in the end output per worker grows by 2% a year " +
        "whatever you save, and that 2% is {g}: better ways of working.",
      ask: "Suppose nobody has new ideas: set {g} to 0.",
      change: "technology_growth",
      to: "0",
      reply:
        "Growth dies out. Saving can make a country richer, but only new ideas keep it growing.",
    },
  ],
};

/** The first year in which the country that saves more also consumes more. */
const overtakes = ({ policy, baseline, scenario }: SolowResponse) =>
  scenario.consumption.findIndex(
    (c, year) => year > policy.policy_year! && c > baseline.consumption[year]!,
  );

export const NK3_LESSON: LessonPlan<Nk3Response> = {
  offer: "Be the central bank: see what it can fix and what it can’t, in 4 short steps.",
  steps: [
    {
      title: "A boom",
      settings: {},
      say:
        "In period 5 people start to spend 1% more. Output goes up, unemployment goes down, and " +
        "inflation climbs to 0.729 points above the bank’s target.",
      ask: "Now pick another event: the bank raises rates by surprise.",
      change: "shock1-kind",
      to: "monetary",
      reply: (r) =>
        `Loans get dearer, so output drops to ${size(lowest(r.output_gap))}% below normal, more ` +
        "people lose their job, and inflation falls. That is how a bank fights inflation.",
    },
    {
      title: "The bank answers",
      settings: {},
      say:
        "Back to the boom. For each point that inflation is above target, this bank raises the real " +
        "interest rate by 0.5 points. That is {φ_π}. It cools down spending.",
      ask: "Make the bank tougher: move the slider to 1.",
      change: "phi_pi",
      to: "1",
      reply: (r) =>
        `Inflation now gets no higher than ${num(highest(r.inflation_gap))} points above target, ` +
        "instead of 0.729.",
    },
    {
      title: "Trouble the bank can’t fix",
      settings: {},
      say: "In a boom, output and inflation go up together, so one higher rate helps with both.",
      ask: "Now let firms’ costs jump. What happens to output and to inflation?",
      change: "shock1-kind",
      to: "cost_push",
      reply: (r) =>
        `Inflation climbs to ${num(highest(r.inflation_gap))} points above target while output falls ` +
        `to ${size(lowest(r.output_gap))}% below normal. A higher rate helps with the first and ` +
        "makes the second worse.",
    },
    {
      title: "The price of being tough",
      settings: { "shock1-kind": "cost_push" },
      say: "So the bank has to choose. A gentle one keeps people in work and lets inflation run.",
      ask: "Try a tough one: move the slider to 1.5.",
      change: "phi_pi",
      to: "1.5",
      reply: (r) =>
        `Inflation stays below ${num(highest(r.inflation_gap))} points instead of 2.15, but output ` +
        `falls to ${size(lowest(r.output_gap))}% below normal instead of 0.729%. Neither is right: ` +
        "it depends on what you care about more.",
    },
  ],
};

export const IMPULSE_LESSON: LessonPlan<ImpulseResponse> = {
  offer: "Hit the economy once and watch the echo, in 3 short steps.",
  steps: [
    {
      title: "One hit",
      settings: {},
      say:
        "People spend 1% more, for one period only. After that nothing else happens, so all you see " +
        "is the echo of that one hit. Economists call it an impulse response.",
      ask: "Let the hit fade slowly instead: choose the persistent demand shock.",
      change: "preset",
      to: "demand.persistent",
      reply: (r) =>
        "Half of the hit is left each period. Added up over all periods, inflation is now " +
        `${num(r.summary.inflation_gap.cumulative, 2)} points above target, twice as much as after ` +
        "the short hit.",
    },
    {
      title: "How long it echoes",
      settings: { preset: "demand.persistent" },
      say:
        "The half-life says how long it takes until half of the biggest effect is gone. For " +
        "inflation it is 7 periods here.",
      ask: "Let more of the hit survive each period: set {ρ} to 0.9.",
      change: "persistence",
      to: "0.9",
      reply: (r) =>
        `Now it takes ${num(r.summary.inflation_gap.half_life!)} periods. The longer the cause lasts, ` +
        "the longer you feel it.",
    },
    {
      title: "What lower inflation costs",
      settings: { preset: "monetary.one_off" },
      say:
        "Here the bank raises its rate by surprise. Inflation falls, but output is lost as well: 2% " +
        "for each point of inflation. That number is the sacrifice ratio.",
      ask: "Make prices react faster to output: set {κ} to 1.",
      change: "kappa",
      to: "1",
      reply: (r) =>
        `Now each point costs ${num(r.summary.sacrifice_ratio!)}%. The ratio is 1 ÷ {κ}: when prices ` +
        "move easily, a small loss of output is enough.",
    },
  ],
};

export const SCHOOLS_LESSON: LessonPlan<SchoolsResponse> = {
  offer: "See why economists disagree, in 2 short steps.",
  steps: [
    {
      title: "One hit, three opinions",
      settings: {},
      say:
        "Economists don’t agree on how strongly things react. Here the same hit, one period of " +
        "extra spending, runs through three sets of assumptions. Output jumps by 1% in all of them. " +
        "Inflation jumps by 0.2, 0.5 or 1.5 points.",
      ask: "Now let the bank raise its rate for one period: choose the one-off monetary shock.",
      change: "preset",
      to: "monetary.one_off",
      reply: (r) =>
        `Output falls by ${size(deepest(r, "monetarist"))}% in the monetarist set and by only ` +
        `${size(deepest(r, "keynesian"))}% in the Keynesian one. Monetarists assume that spending ` +
        "depends a lot on the interest rate, Keynesians that it depends little.",
    },
    {
      title: "How stubborn are prices?",
      settings: {},
      say:
        "The other disagreement is about prices. The Keynesian set has slow ones, the new classical " +
        "set very fast ones.",
      ask: "Let firms’ costs jump once: choose the one-off cost-push shock.",
      change: "preset",
      to: "cost_push.one_off",
      reply: (r) =>
        `Inflation jumps by 1 point everywhere. Five periods later ${num(later(r, "keynesian"), 2)} ` +
        "points are left in the Keynesian set, and almost nothing in the new classical one. The " +
        "model can’t say who is right. Only data can.",
    },
  ],
};

type SchoolId = SchoolsResponse["schools"][number]["id"];
const school = (r: SchoolsResponse, id: SchoolId) => r.schools.find((s) => s.id === id)!;
const deepest = (r: SchoolsResponse, id: SchoolId) => lowest(school(r, id).output_gap);
const later = (r: SchoolsResponse, id: SchoolId) => school(r, id).inflation_gap[5]!;

export const MONTE_CARLO_LESSON: LessonPlan<MonteCarloResponse> = {
  offer: "See what you can say about a future that depends on luck, in 4 short steps.",
  steps: [
    {
      title: "Many possible futures",
      settings: {},
      say:
        "Every period something unexpected changes how much people spend. Nobody can say which way, " +
        "so the page works out 2000 possible futures. In 9 out of 10, output at the end is within " +
        "about 1.9% of normal: the wide band.",
      ask: "Make the surprises twice as big: set {σ} to 2.",
      change: "sigma-0",
      to: "2",
      reply: (r) =>
        `The band is twice as wide: from ${size(r.summary.output_gap.mc_q05)}% below normal to ` +
        `${num(r.summary.output_gap.mc_q95)}% above.`,
    },
    {
      title: "Too few futures",
      settings: {},
      say:
        "The shaded bands come from the runs. The dashed lines are the exact answer, which this " +
        "model happens to have. With 2000 futures they are close.",
      ask: "Work out only 100: set {N} to 100.",
      change: "n_paths",
      to: "100",
      reply:
        "The bands get ragged and miss the dashed lines. With few futures, a handful of lucky ones " +
        "changes the picture.",
    },
    {
      title: "Other luck",
      settings: {},
      say: "The seed fixes the luck, so you can get the same run again tomorrow.",
      ask: "Try other luck: set the seed to 1.",
      change: "seed",
      to: "1",
      reply:
        "Five other sample futures, but nearly the same bands. If another seed changed your " +
        "conclusion, you would need more futures.",
    },
    {
      title: "What the bank can do",
      settings: {},
      say:
        "The bank can’t stop the surprises. But look at the inflation graph: in 9 out of 10 futures " +
        "it ends between 3.68 points below target and 3.87 above.",
      ask: "Make the bank react more to inflation: set {φ_π} to 1.",
      change: "phi_pi",
      to: "1",
      reply: (r) =>
        `Now it ends between ${size(r.summary.inflation_gap.mc_q05)} below and ` +
        `${num(r.summary.inflation_gap.mc_q95)} above. The surprises are the same, but they do less ` +
        "harm.",
    },
  ],
};

export const SENSITIVITY_LESSON: LessonPlan<SensitivityResponse> = {
  offer: "Find out which setting matters most, in 3 short steps.",
  steps: [
    {
      title: "Which bar is longest?",
      settings: {},
      say:
        "After a hit, it takes 4.06 periods until half of the effect is gone. The page moves each " +
        "setting 10% down and 10% up and measures again. The longest bars matter most: {κ} and " +
        "{φ_π}.",
      ask: "Move the settings further: set {δ} to 0.2.",
      change: "delta",
      to: "0.2",
      reply: (r) => {
        const { low, high } = r.tornado.find((bar) => bar.parameter === "kappa")!;
        return (
          `All bars get longer, but not evenly. A lower {κ} takes it up to ${num(low!)} periods, a ` +
          `higher one only down to ${num(high!)}. So the effect isn’t a straight line.`
        );
      },
    },
    {
      title: "One setting, all the way",
      settings: {},
      say:
        "The other graph tries many values of {κ}. The echo is shortest near 1. Past 2 the line " +
        "stops: there the economy never settles down.",
      ask: "Sweep {φ_π} instead.",
      change: "sweep_parameter",
      to: "phi_pi",
      reply:
        "The same curve. In this model {κ} and {φ_π} are always multiplied, so doubling one does " +
        "what doubling the other does.",
    },
    {
      title: "Another question, another answer",
      settings: {},
      say: "What matters most depends on what you ask.",
      ask: "Ask what lower inflation costs in lost output: choose the sacrifice ratio.",
      change: "outcome",
      to: "sacrifice_ratio",
      reply:
        "Only {κ} has a bar now. In this model the cost depends on how fast prices react and on " +
        "nothing else, not even on the bank.",
    },
  ],
};
