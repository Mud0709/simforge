/** IB Foundations Q5: expected value and fair games (Maths AA 4.7). */
import { spec } from "@/lib/fields";
import { apart, COLOURS, money, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["quant.foundations.expected_value"];
const S = "ExpectedValueRequest";

/** The prizes of a run, in the order of the wheel. */
export const prizesOf = ({ parameters: p }: R) => [p.prize_1!, p.prize_2!, p.prize_3!, p.prize_4!];

function answer({ parameters: p, result: r }: R): string {
  const [worth, price] = apart(r.expected, p.price!, money);
  const played = `In ${p.games!.toLocaleString("en")} simulated games the average prize was ${money(r.average)}.`;
  if (r.fair)
    return `This game is fair: a prize is worth ${worth} on average, exactly what a game costs. On average you neither gain nor lose. ${played}`;
  const gap = money(Math.abs(r.gain));
  return r.gain < 0
    ? `This game is not worth playing for the money. A prize is worth ${worth} on average and a game costs ${price}, so you lose ${gap} a game on average. ${played}`
    : `This game is worth playing for the money. A prize is worth ${worth} on average and a game costs ${price}, so you gain ${gap} a game on average. ${played}`;
}

const dollars = (max: number, step = 0.5) => ({ slider: { min: 0, max, step } });
const SUB = { 1: "₁", 2: "₂", 3: "₃" } as const;
const chance = { slider: { min: 0, max: 1, step: 0.01 } };

export const expectedValue: KitModule<R> = {
  groups: [
    {
      legend: "The game",
      fields: [
        spec(S, "price", "Price of a game", "$", {
          ...dollars(10, 0.05),
          plain: "What you pay each time you play.",
        }),
        ...([1, 2, 3] as const).flatMap((i) => [
          spec(S, `prize_${i}`, `Prize ${i}`, "$", {
            ...dollars(20),
            letter: `x${SUB[i]}`,
            plain: "What you win if this one comes up.",
          }),
          spec(S, `chance_${i}`, `Chance of prize ${i}`, "", {
            ...chance,
            letter: `p${SUB[i]}`,
            plain: "0.5 is every second game, 0.1 is one in ten.",
          }),
        ]),
        spec(S, "prize_4", "Prize 4, with the rest of the chance", "$", {
          ...dollars(100, 1),
          letter: "x₄",
          plain: "The rarest prize: it comes up when the other three don’t.",
        }),
      ],
    },
    {
      legend: "Playing it",
      fields: [
        spec(S, "games", "Games played", "", {
          slider: { min: 10, max: 5000, step: 10 },
          letter: "n",
          plain: "How many times the computer plays the game.",
        }),
        spec(S, "seed", "Luck: another number, other results", "", {
          plain: "The same number always gives the same games.",
        }),
      ],
    },
  ],
  tryThis: [
    "Which price would make this game fair? Work it out, then try it.",
    "Play only 10 games, with a few different numbers for the luck. Could you tell that the game is bad?",
    "Double prize 4. Is a game worth playing now, although you still mostly win little?",
    "Play 5000 games. Where does the average settle, and why there?",
  ],
  before: "Set the prizes and the price, then run. What a game is worth appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Expected value of a prize, E(X)", value: r.expected, unit: "$" },
      { label: "Your average gain a game", value: r.gain, unit: "$" },
      { label: "Average prize in the played games", value: r.average, unit: "$" },
      { label: "Standard deviation of a prize (HL)", value: r.spread, unit: "$" },
    ],
    how: "Exact, except the played games, which are simulated",
  }),
  answer,
  marks: [
    {
      chart: "The average prize",
      phrase: /average prize was \$[\d.,]*\d/,
      trace: "Average prize so far",
      at: ({ x }) => x.length - 1,
    },
  ],
  charts: (run) => {
    const { parameters: p, result: r, lines } = run;
    const names = prizesOf(run).map((v, i) => `Prize ${i + 1}: ${money(v)}`);
    const bar = (name: string, y: number[], color: string) => ({
      type: "bar" as const,
      name,
      x: names,
      y: y.map((v) => 100 * v),
      marker: { color },
    });
    return [
      {
        tab: "Average so far",
        title: "The average prize as more games are played",
        data: traces(lines, {
          average: { kind: "line", colour: COLOURS.blue },
          expected: { kind: "line", colour: COLOURS.green, dash: "dash" },
          price: { kind: "line", colour: COLOURS.orange, dash: "dot" },
        }),
        layout: {
          xaxis: { title: { text: "Games played" }, type: "log" },
          yaxis: { title: { text: "Money ($)" }, rangemode: "tozero" },
        },
        note: `Each step to the right on this scale multiplies the number of games. ${p.games! < 500 ? "With so few games luck still rules: play more to see the average settle." : "Luck rules at first; later the average stays closer to the expected value."}`,
      },
      {
        tab: "Prizes",
        title: "How often each prize comes up",
        data: [
          bar("Chance", r.chances, COLOURS.green),
          bar(
            "Share of the played games",
            r.won.map((n) => n / p.games!),
            COLOURS.blue,
          ),
        ],
        layout: {
          barmode: "group",
          yaxis: { title: { text: "Share (%)" }, rangemode: "tozero" },
        },
      },
    ];
  },
  tables: (run) => [
    {
      title: "Each prize",
      columns: ["Prize ($)", "Chance", "Prize × chance ($)", "Times won"],
      rows: prizesOf(run).map(
        (v, i) =>
          [
            `Prize ${i + 1}`,
            v,
            run.result.chances[i]!,
            v * run.result.chances[i]!,
            run.result.won[i]!,
          ] as const,
      ),
    },
    {
      title: "The game",
      columns: ["Value"],
      rows: [
        ["Expected value, E(X) ($)", run.result.expected],
        ["Expected gain a game ($)", run.result.gain],
        ["Fair", run.result.fair ? "yes" : "no"],
        ["Variance (HL)", run.result.variance],
        ["Standard deviation (HL) ($)", run.result.spread],
        ["Prizes less prices over all the played games ($)", run.result.balance],
        ["How far such an average usually is from E(X) ($)", run.result.typical_gap],
      ],
    },
  ],
};
