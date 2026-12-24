/** IB Foundations P6: two-source interference (Physics C.3). */
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces, wavelengths, whole } from "./build";
import type { FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.interference"];
const S = "InterferenceRequest";
const light = (v: FormValues) => v.waves === "light";
const sound = (v: FormValues) => v.waves === "sound";

/** Light is read in mm on the screen, sound in m along the line. */
export const isLight = (r: R) => r.parameters.waves === "light";
export const unitOf = (r: R) => (isLight(r) ? "mm" : "m");
export const shownPlace = (r: R, metres: number) => (isLight(r) ? 1e3 * metres : metres);
export const chosen = ({ parameters: p }: R) =>
  p.waves === "light" ? p.screen_place! : p.listener!;
const words = (r: R) =>
  isLight(r)
    ? { thing: "light", strong: "bright", weak: "dark" }
    : { thing: "sound", strong: "loud", weak: "quiet" };

/**
 * What the width of the slits leaves of the intensity at the chosen place, from 0 to 1. Only for
 * words and the picture: the run's own intensity already contains it.
 */
export function throughSlits({ parameters: p, result: s }: R): number {
  if (p.waves !== "light" || !p.slit_width || !p.screen_place) return 1;
  const sine = (p.screen_place * 1e-3) / Math.hypot(p.screen_place * 1e-3, p.screen!);
  const beta = (Math.PI * p.slit_width * 1e-3 * sine) / s.wavelength;
  return (Math.sin(beta) / beta) ** 2;
}

function answer(r: R): string {
  const { result: s } = r;
  const { thing, strong, weak } = words(r);
  const unit = unitOf(r);
  const first = s.fringes.find((f) => f.kind === "weak");
  const start = first
    ? "The waves cancel wherever one has travelled half a wavelength further than the other, or 1½, or 2½: " +
      `here, first ${num(shownPlace(r, first.place))} ${unit} from the middle. `
    : "These waves cancel nowhere: the sources are so close together that no path is ever half a wavelength longer. ";
  const place = chosen(r);
  if (place === 0)
    return `${start}You are in the middle, where both paths are equal, so the waves arrive in step and it is ${strong}.`;
  const off = Math.abs(s.waves_difference - Math.round(s.waves_difference));
  const nearly = Math.min(off, 0.5 - off) > 0.005 ? "almost " : "";
  const left = throughSlits(r);
  const dim = left < 0.05 ? "almost no light" : left < 0.5 ? "less light" : "";
  const how =
    s.meeting === "opposite"
      ? `so they arrive ${nearly}opposite and it is ${weak}`
      : (s.meeting === "in_step"
          ? `so they arrive ${nearly}in step`
          : `so they partly ${off > 0.25 ? "cancel" : "add up"}`) +
        (dim
          ? `, but slits this wide send ${dim} that way`
          : s.meeting === "in_step"
            ? ` and the ${thing} is ${strong}`
            : "");
  return `${start}At your place, ${whole(Math.abs(place))} ${unit} out, the difference is ${wavelengths(s.waves_difference)}, ${how}.`;
}

export const interference: KitModule<R> = {
  groups: [
    {
      legend: "The two sources",
      fields: [
        choice(
          S,
          "waves",
          "Waves",
          {
            light: "Light through two slits",
            sound: "Sound from two speakers",
          },
          "Two sources that send out the same waves in step.",
        ),
        {
          field: spec(S, "wavelength", "Wavelength of the light", "nm", {
            slider: { min: 400, max: 700, step: 1 },
            choices: [
              { label: "Red", value: 633 },
              { label: "Green", value: 532 },
              { label: "Blue", value: 450 },
            ],
            letter: "λ",
            plain: "The length of one wave. For light, it decides the colour.",
          }),
          when: light,
        },
        {
          field: spec(S, "slit_gap", "Distance between the slits", "mm", {
            slider: { min: 0.1, max: 1, step: 0.05 },
            letter: "d",
            plain: "How far apart the two slits are.",
          }),
          when: light,
        },
        {
          field: spec(S, "frequency", "Frequency", "Hz", {
            slider: { min: 200, max: 3000, step: 50 },
            letter: "f",
            plain: "How high the note is.",
          }),
          when: sound,
        },
        {
          field: spec(S, "speaker_gap", "Distance between the speakers", "m", {
            slider: { min: 0.1, max: 4, step: 0.1 },
            letter: "d",
            plain: "How far apart the two speakers are.",
          }),
          when: sound,
        },
      ],
    },
    {
      legend: "Where you look or listen",
      fields: [
        {
          field: spec(S, "screen", "Distance to the screen", "m", {
            slider: { min: 0.5, max: 5, step: 0.1 },
            letter: "D",
            plain: "How far the light travels before it hits the screen.",
          }),
          when: light,
        },
        {
          field: spec(S, "screen_place", "Place on the screen, from the middle", "mm", {
            slider: { min: -20, max: 20, step: 0.1 },
            letter: "x",
            plain: "The spot on the screen you look at.",
          }),
          when: light,
        },
        {
          field: spec(S, "line_distance", "Distance from the speakers", "m", {
            slider: { min: 1, max: 10, step: 0.5 },
            letter: "D",
            plain: "How far in front of the speakers you walk.",
          }),
          when: sound,
        },
        {
          field: spec(S, "listener", "Steps to the side, from the middle", "m", {
            slider: { min: -5, max: 5, step: 0.05 },
            letter: "x",
            plain: "Where you stand on your walk past the speakers.",
          }),
          when: sound,
        },
      ],
    },
    {
      legend: "More settings",
      more: true,
      fields: [
        {
          field: spec(S, "slit_width", "Width of each slit, 0 for very narrow (HL)", "mm", {
            slider: { min: 0, max: 0.1, step: 0.01 },
          }),
          when: light,
        },
        { field: spec(S, "sound_speed", "Speed of sound", "m/s", { slider: null }), when: sound },
      ],
    },
  ],
  tryThis: (v) =>
    v.waves === "sound"
      ? [
          "Walk along the line, from 0 to 1.2 m. Where does it get quiet, and where loud again?",
          "Double the frequency. Do the quiet places move closer together?",
          "Put the speakers 0.1 m apart. Is there still a quiet place?",
        ]
      : [
          "Change red light to blue. What happens to the bright fringes?",
          "Move the slits closer together. Do the fringes move closer too?",
          "Find the first dark place on the screen. How much longer is one path there?",
          "HL: set the slits 0.3 mm apart and make each 0.1 mm wide. Which bright fringe disappears?",
        ],
  before: "Choose your two sources and run. The pattern they make appears here.",
  readings: (r) => {
    const { result: s } = r;
    const { strong } = words(r);
    const firstStrong = s.fringes.find((f) => f.kind === "strong");
    const here = "Intensity there, against the middle";
    return {
      items: [
        isLight(r)
          ? { label: "Fringe spacing", value: 1e3 * s.spacing, unit: "mm" }
          : {
              label: "First loud place beside the middle",
              value: firstStrong?.place ?? "none",
              unit: firstStrong ? "m" : undefined,
            },
        isLight(r)
          ? { label: "Path difference at your place", value: 1e9 * s.path_difference, unit: "nm" }
          : { label: "Path difference at your place", value: s.path_difference, unit: "m" },
        { label: "In wavelengths", value: s.waves_difference },
        { label: here, value: 100 * s.intensity, unit: "%" },
      ],
      how: isLight(r)
        ? "Exact path lengths; fringe distance from s = λD/d"
        : `Exact path lengths; ${strong} means a path difference of nλ`,
      about: { screen_place: here, listener: here, slit_width: here },
    };
  },
  answer,
  marks: [
    {
      chart: "The pattern",
      phrase: /first ([\d.]+) m?m from the middle/,
      trace: "Intensity",
      at: ({ x, said }) =>
        x.reduce<number>(
          (best, v, i) =>
            Math.abs(Number(v) - said) < Math.abs(Number(x[best]) - said) ? i : best,
          0,
        ),
    },
    { chart: "The pattern", phrase: /At your place/, trace: "The place you chose", at: () => 0 },
    { chart: "How much further", phrase: /At your place/, trace: "At the place", at: () => 0 },
  ],
  charts: (r) => {
    const x = isLight(r) ? "Place on the screen (mm)" : "Place along the line (m)";
    const colour = isLight(r) ? COLOURS.blue : COLOURS.purple;
    const most = Math.max(...r.lines.find((l) => l.id === "difference")!.y);
    return [
      {
        tab: "Pattern",
        title: isLight(r) ? "The pattern on the screen" : "The pattern along the line",
        data: traces(r.lines, {
          pattern: { kind: "line", colour },
          one_slit: { kind: "line", colour: COLOURS.grey, dash: "dash" },
          place: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: x } },
          yaxis: { title: { text: "Intensity (middle = 1)" }, range: [-0.1, 1.08] },
        },
      },
      {
        tab: "Path difference",
        title: "How much further one wave travels",
        data: traces(r.lines, {
          difference: { kind: "line", colour },
          place_difference: { kind: "dots", colour: COLOURS.orange },
        }),
        layout: {
          xaxis: { title: { text: x } },
          yaxis: {
            title: { text: "Path difference (wavelengths)" },
            rangemode: "tozero",
            ...(most <= 6 && { dtick: 0.5 }),
          },
        },
        note: `Whole numbers are ${words(r).strong} places. Halves in between are ${words(r).weak} ones.`,
      },
    ];
  },
  tables: (r) => {
    const { result: s } = r;
    const { strong, weak } = words(r);
    const unit = unitOf(r);
    const title = (w: string) => w[0]!.toUpperCase() + w.slice(1);
    return [
      {
        title: `The nearest ${strong} and ${weak} places on one side`,
        columns: [
          "Path difference (wavelengths)",
          `Exact place (${unit})`,
          `From s = λD/d (${unit})`,
          "Intensity (middle = 1)",
        ],
        rows: s.fringes.map((f, i) => [
          `${title(f.kind === "strong" ? strong : weak)} ${Math.floor(i / 2) + 1}`,
          f.waves_difference,
          shownPlace(r, f.place),
          shownPlace(r, f.formula_place),
          f.intensity,
        ]),
      },
      {
        title: "Your place",
        columns: ["Value"],
        rows: [
          ["Wavelength (m)", s.wavelength],
          ["Path difference (m)", s.path_difference],
          ["Path difference (wavelengths)", s.waves_difference],
          ["Phase difference (°)", s.phase_difference],
          ["Intensity (middle = 1)", s.intensity],
          [`${title(strong)} places on each side`, s.strong_places],
        ],
      },
    ];
  },
};
