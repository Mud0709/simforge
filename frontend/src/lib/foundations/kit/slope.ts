/** IB Foundations P2: forces on a slope (Physics A.2). */
import { spec } from "@/lib/fields";
import { COLOURS, distinct, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.slope"];
const S = "SlopeRequest";
const newtons = (v: number, sig = 3) => `${whole(Math.abs(v), sig)} N`;

function answer({ parameters: p, result: r }: R): string {
  const [pull, limit, friction] = distinct(
    [r.push_along_slope - r.weight_down_slope, r.friction_limit, r.friction].map(Math.abs),
    newtons,
  ) as [string, string, string];
  const steepest = `${whole(r.slipping_angle)}°`;
  const start =
    r.push_to_move_up === null
      ? "Pushing harder at this angle would lift it off before it moved up."
      : `A push of more than ${newtons(r.push_to_move_up)} would start it up the slope.`;
  if (r.state === "rests") {
    if (r.friction === 0)
      return "The block will not slide: nothing pulls it along the slope, so friction has nothing to do.";
    const why =
      p.push === 0
        ? `its weight pulls it down the slope with ${pull}`
        : `the push and its weight together pull it ${r.friction < 0 ? "up" : "down"} the slope with ${pull}`;
    return (
      `The block will not slide: ${why}, and friction can hold up to ${limit}. ` +
      (p.push === 0 ? `It would slide on a slope steeper than ${steepest}.` : start)
    );
  }
  const gain = `${whole(Math.abs(r.acceleration))} m/s`;
  if (r.state === "slides_up")
    return p.slope_angle === 0
      ? `The block will slide, ${gain} faster every second. It is pushed along with ${pull}, more than the ${limit} friction can hold at rest. Once it moves, friction is ${friction}.`
      : `The block will slide up the slope, ${gain} faster every second. The push is ${pull} more than the pull of its weight down the slope, and friction at rest can hold only ${limit}. Once it moves, friction is ${friction}.`;
  if (p.push! > 0 && r.push_to_hold === 0)
    return `The block will slide down, ${gain} faster every second, and the push is the cause. It lifts the block a little, so friction at rest can hold only ${limit} against a pull of ${pull}. Without the push it would stay.`;
  return (
    `The block will slide down, ${gain} faster every second. ` +
    `${p.push === 0 ? "Its weight pulls" : "Even with the push, its weight pulls"} it down the slope with ${pull}, more than the ${limit} friction can hold at rest. ` +
    `Once it moves, friction is ${friction}. ` +
    (p.push === 0
      ? r.slipping_angle > 0
        ? `It would stay put below ${steepest}.`
        : "With no friction it slides on any slope."
      : r.push_to_hold === null
        ? "No push at this angle can hold it."
        : `A push of ${newtons(r.push_to_hold)} would hold it.`)
  );
}

export const slope: KitModule<R> = {
  groups: [
    {
      legend: "The slope",
      fields: [
        spec(S, "slope_angle", "Slope angle", "°", {
          slider: { min: 0, max: 80, step: 1 },
          letter: "θ",
          plain: "0° is flat ground, 80° is almost a wall.",
        }),
        spec(S, "static_friction", "Static friction μs", "", {
          slider: { min: 0, max: 1.5, step: 0.05 },
          letter: "μs",
          plain: "How hard the surfaces grip before the block moves. 0 is no grip.",
        }),
        spec(S, "dynamic_friction", "Dynamic friction μd", "", {
          slider: { min: 0, max: 1.5, step: 0.05 },
          letter: "μd",
          plain: "How hard they grip while the block slides.",
        }),
      ],
    },
    {
      legend: "The block",
      fields: [
        spec(S, "mass", "Mass", "kg", {
          slider: { min: 0.5, max: 20, step: 0.5 },
          letter: "m",
          plain: "How much matter the block has.",
        }),
        spec(S, "push", "Push up the slope", "N", {
          slider: { min: 0, max: 150, step: 1 },
          letter: "F",
          plain: "Your push up the slope.",
        }),
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        spec(S, "push_angle", "Push angle above the slope", "°"),
        spec(S, "gravity", "Gravity g", "N/kg"),
      ],
    },
  ],
  tryThis: [
    "Lower the slope one degree at a time. At which angle does the block stay?",
    "Double the mass. Does it slide any faster?",
    "Push with 30 N, then 60 N. In which direction does friction act each time?",
    "Tilt the push away from the slope. Why does friction get weaker?",
  ],
  before: "Set the slope and run. The forces on the block appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Acceleration along the slope", value: r.acceleration, unit: "m/s²" },
      { label: "Friction", value: Math.abs(r.friction), unit: "N" },
      { label: "Most static friction can hold", value: r.friction_limit, unit: "N" },
      { label: "Push from the slope (normal force)", value: r.normal_force, unit: "N" },
    ],
    how: "From exact formulas; up the slope counts as positive",
  }),
  answer,
  marks: [
    { chart: "Friction for", phrase: /friction is [\d.,]+ N/, trace: "This run", at: () => 0 },
    {
      chart: "Friction for",
      phrase: /with [\d.,]+ N(?=, and friction)/,
      trace: "This run",
      at: () => 0,
    },
  ],
  charts: (r) => [
    {
      tab: "Friction",
      title: "Friction for each push",
      data: traces(r.lines, {
        slides_down: { kind: "line", colour: COLOURS.orange },
        rests: { kind: "line", colour: COLOURS.green },
        slides_up: { kind: "line", colour: COLOURS.blue },
        now: { kind: "dots", colour: COLOURS.purple },
      }),
      layout: {
        xaxis: { title: { text: "Push up the slope (N)" }, rangemode: "tozero" },
        yaxis: { title: { text: "Friction, up the slope positive (N)" } },
      },
      names: {
        "Sliding down": "Slides down",
        "Not moving": "Stays",
        "Sliding up": "Slides up",
      },
      note: "At rest, friction changes to match the push. It drops when the block starts to move, because dynamic friction is weaker.",
    },
  ],
  tables: ({ result: r }) => [
    {
      title: "Forces",
      columns: ["Size (N)", "Direction"],
      rows: [
        ["Weight", r.weight, "straight down"],
        ["Weight along the slope", r.weight_down_slope, "down the slope"],
        ["Weight into the slope", r.weight_into_slope, "into the slope"],
        ["Push along the slope", r.push_along_slope, "up the slope"],
        ["Normal force", r.normal_force, "away from the slope"],
        [
          "Friction",
          Math.abs(r.friction),
          r.friction === 0 ? "none" : r.friction > 0 ? "up the slope" : "down the slope",
        ],
        [
          "Net force",
          Math.abs(r.net_force),
          r.net_force === 0 ? "none" : r.net_force > 0 ? "up the slope" : "down the slope",
        ],
      ],
    },
    {
      title: "Limits",
      columns: ["Value"],
      rows: [
        ["Most static friction can hold (N)", r.friction_limit],
        ["Steepest slope it rests on with no push (°)", r.slipping_angle],
        ["Smallest push that stops it sliding down (N)", r.push_to_hold ?? "none can"],
        ["Push that starts it up the slope (N)", r.push_to_move_up ?? "it lifts off first"],
      ],
    },
  ],
};
