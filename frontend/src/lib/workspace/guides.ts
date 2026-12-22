/**
 * "How to use this": what a page is for and how to read its graph, for someone meeting the model
 * for the first time. Every number here is what the page shows with its starting settings;
 * e2e/guides.spec.ts runs the pages and holds them to that.
 */

export interface Guide {
  /** The question the page answers. */
  purpose: string;
  /** One thing to do, and what to look for. */
  tryIt: readonly string[];
  /** What each mark on the graph means, by the name a reader would give it. */
  reading: readonly (readonly [mark: string, meaning: string])[];
  /** Where the model stops being realistic. */
  limits: string;
}

export const GUIDES = {
  solow: {
    purpose:
      "Can a country get richer forever just by saving more? Savings pay for machines, but each " +
      "extra machine adds less than the last, while more machines also means more wearing out. " +
      "In the end all the saving goes on replacing old machines and equipping new workers, and " +
      "growth from saving stops.",
    tryIt: [
      "Press Run model and open the Consumption tab. When saving rises in year 20, people " +
        "consume less at first. They only overtake the grey line in year 42.",
      "Now set the new savings rate to 0.5 and run again. This time they never catch up: it is " +
        "possible to save too much.",
    ],
    reading: [
      ["Grey line", "the country if it never changes its saving."],
      ["Orange line", "the same country, with the new savings rate from the dotted line onwards."],
      [
        "Dashed lines",
        "on Capital, the level each one settles at, called the steady state. On Consumption, the most people can consume in the long run.",
      ],
      [
        "Flat",
        "does not mean poor. Capital and consumption leave out growth from technology. The " +
          "Output per worker tab puts it back, and that line keeps rising.",
      ],
    ],
    limits:
      "There are no recessions, no government and no trade, and technology improves at a fixed " +
      "rate that nobody explains. Use it to see why saving alone runs out of power, not to " +
      "forecast a real country.",
  },
  nk3MonteCarlo: {
    purpose:
      "How sure can a forecast be when surprises keep hitting the economy? Nobody knows the next " +
      "surprise, so the page plays out 2,000 possible futures with random ones and shows how far " +
      "apart they end up.",
    tryIt: [
      "Press Run Monte Carlo. Then double the standard deviation from 1 to 2 and run again: " +
        "surprises twice as big make the band twice as wide.",
      "Press New seed and run again. The grey lines are all different, but the band hardly " +
        "moves. One future is luck; the spread is not.",
    ],
    reading: [
      ["Zero", "the economy at its normal level. On Output, 1 is about 1% above it."],
      ["Grey lines", "five of the futures. Do not follow one: none of them is the forecast."],
      ["Dark band", "the middle half of all the futures in that period."],
      ["Light band", "9 in 10 of them. The other 1 in 10 falls outside, so it is not a limit."],
      ["Dashed lines", "where the light band should end, worked out exactly instead of by luck."],
    ],
    limits:
      "The size of the surprises is your choice, not measured from data, and very large ones are " +
      "almost impossible here. Real crises are bigger and come in clusters, so a real forecast " +
      "deserves a wider band than this.",
  },
} as const satisfies Record<string, Guide>;
