/** IB Foundations Q2: correlation and the regression lines (Maths AA 4.4 and 4.10). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { choice, COLOURS, compact, distinct, list, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.regression"];
const S = "FoundationsRegressionRequest";
const HOURS = [1, 2, 3, 4, 5, 6, 7, 8];
const SCORES = [50, 47, 62, 54, 68, 58, 79, 70];

/** The quantity you know, the one you want, and the line that links them. */
export const roles = ({ parameters: p, result: r }: R) =>
  p.predict === "y"
    ? { known: "x", wanted: "y", line: r.y_on_x, mean: r.mean_y }
    : { known: "y", wanted: "x", line: r.x_on_y!, mean: r.mean_x };

/** How well a straight line does. The limits are a rule of thumb, as the page says. */
const how = (r: number) => {
  const size = Math.abs(r);
  return size >= 0.9 ? "well" : size >= 0.6 ? "roughly" : size >= 0.3 ? "only loosely" : null;
};

/** r with enough figures not to read as 1, or as the other side of one of those limits. */
function sayR(r: number): string {
  for (let sig = 3; sig <= 6; sig++) {
    const text = compact(r, sig);
    const read = Number(r.toPrecision(sig));
    if (Math.abs(r) === 1 || (Math.abs(read) < 1 && how(read) === how(r))) return `r = ${text}`;
  }
  return `r is almost ${r > 0 ? "1" : "−1"}`;
}

function answer(run: R): string {
  const { parameters: p, result: r } = run;
  const { known, wanted, line, mean } = roles(run);
  if (r.r === null)
    return `x says nothing about y here, because every y is ${compact(mean)}. The best guess for y is always ${compact(mean)}.`;
  const well = how(r.r);
  const at = `At ${known} = ${compact(p.known!)} the line gives ${wanted} = ${compact(r.prediction)}`;
  const [low, high] = distinct([r.known_low, r.known_high], compact);
  const outside = `, but the data only cover ${known} from ${low} to ${high}, so nothing shows that the line carries on that far.`;
  const few = r.n < 6 ? ` With only ${r.n} pairs, a link like this can easily be chance.` : "";
  if (!well) {
    // The spread of the wanted values, from what the line leaves over.
    const spread = r.typical_miss / Math.sqrt(1 - r.r ** 2);
    const guess =
      Math.abs(r.prediction - mean) < 0.3 * spread
        ? `, about the same as just guessing the mean, ${compact(mean)}.`
        : `. The mean is ${compact(mean)}.`;
    return `A straight line hardly helps to predict ${wanted} from ${known}, because the points hardly follow one (${sayR(r.r)}). ${at}${r.inside_data ? guess : outside}`;
  }
  const each = `Each extra 1 in ${known} goes with ${compact(Math.abs(line.gradient))} ${line.gradient > 0 ? "more" : "less"} in ${wanted}.`;
  const lie =
    r.typical_miss === 0
      ? "all the points lie on one straight line"
      : well === "well"
        ? "the points lie close to a straight line"
        : "the points are scattered around a straight line";
  const inside =
    r.typical_miss > 0
      ? `, and the points typically miss the line by ${compact(r.typical_miss, 2)}.`
      : ".";
  return `${known} predicts ${wanted} ${well}, because ${lie} (${sayR(r.r)}). ${each} ${at}${r.inside_data ? inside : outside}${few}`;
}

export const regression: KitModule<R> = {
  groups: [
    {
      legend: "Your data",
      fields: [
        list(S, "x", "x values", HOURS, "What you know about each student: hours of revision."),
        list(
          S,
          "y",
          "y values, in the same order",
          SCORES,
          "What you want to predict: the test score.",
        ),
      ],
    },
    {
      legend: "The prediction",
      fields: [
        choice(
          S,
          "predict",
          "Predict",
          { y: "y, when you know x", x: "x, when you know y" },
          "Which of the two to guess from the other.",
        ),
        spec(S, "known", "The value you know", "", {
          slider: null,
          plain: "The value to make a guess for.",
        }),
      ],
    },
  ],
  tryThis: (v) =>
    v.predict === "x"
      ? [
          "Predict x from y = 79. Then predict y from your answer: do you get 79 back?",
          "Make the points more scattered. What happens to the angle between the two lines?",
          "Change the data so that r = 1. Where are the two lines now?",
        ]
      : [
          "Change the last y value to 20. How much does one odd point move the line?",
          "Predict y for x = 20. Should you trust it?",
          "Add 100 to every y value. Which numbers change, and which don’t?",
          "Swap two of the y values. What happens to r?",
        ],
  before: "Type in your pairs and run. The points and the best line appear here.",
  readings: (run) => {
    const { wanted, line } = roles(run);
    return {
      items: [
        { label: `Predicted ${wanted}`, value: run.result.prediction },
        { label: "Correlation r", value: run.result.r ?? "not defined" },
        { label: "Gradient", value: line.gradient },
        { label: "Intercept", value: line.intercept },
      ],
      how: "From the least-squares formulas, with exact sums",
    };
  },
  answer,
  marks: [
    {
      chart: "The data",
      phrase: /the line gives [xy] = [\d.,−]*\d/,
      trace: "Prediction",
      at: () => 0,
    },
  ],
  charts: (run) => [
    {
      tab: "Graph",
      title: "The data and the line",
      data: traces(run.lines, {
        y_on_x: {
          kind: "line",
          colour: COLOURS.orange,
          dash: run.parameters.predict === "y" ? undefined : "dash",
        },
        x_on_y: {
          kind: "line",
          colour: COLOURS.green,
          dash: run.parameters.predict === "x" ? undefined : "dash",
        },
        points: { kind: "dots", colour: COLOURS.blue },
        mean: { kind: "dots", colour: INK },
        prediction: { kind: "dots", colour: COLOURS.purple },
      }),
      layout: { xaxis: { title: { text: "x" } }, yaxis: { title: { text: "y" } } },
      names: { "Line for predicting y": "y on x", "Line for predicting x": "x on y" },
      note: "Both lines go through the mean point. The solid one makes your prediction.",
    },
  ],
  tables: (run) => {
    const { result: r } = run;
    const { known, wanted } = roles(run);
    return [
      {
        title: "How strong is the link?",
        columns: ["Value"],
        rows: [
          ["Pairs", r.n],
          ["Mean of x", r.mean_x],
          ["Mean of y", r.mean_y],
          ["r", r.r],
          ["r²", r.r_squared],
          [`Typical distance from the line, in ${wanted}`, r.typical_miss],
        ],
      },
      {
        title: "The two lines",
        columns: ["Gradient", "Intercept", "Use it to"],
        rows: [
          ["y = ax + b", r.y_on_x.gradient, r.y_on_x.intercept, "predict y from x"],
          [
            "x = cy + d",
            r.x_on_y?.gradient ?? null,
            r.x_on_y?.intercept ?? null,
            "predict x from y",
          ],
        ],
      },
      {
        title: "The prediction",
        columns: ["Value"],
        rows: [
          [`Known ${known}`, run.parameters.known!],
          [`Predicted ${wanted}`, r.prediction],
          [
            "Inside the data?",
            r.inside_data ? "inside (interpolation)" : "outside (extrapolation)",
          ],
        ],
      },
    ];
  },
};
