/** IB Foundations P20: energy levels and spectra of hydrogen (Physics E.1). */
import type { Data } from "plotly.js";

import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { COLOURS, traces } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.levels"];
const S = "LevelsRequest";
/** The colour's name, for a wavelength that can be seen. */
export const colourName = (nm: number) =>
  nm < 440
    ? "violet"
    : nm < 490
      ? "blue"
      : nm < 565
        ? "green"
        : nm < 595
          ? "yellow"
          : nm < 625
            ? "orange"
            : "red";

function answer({ parameters: p, result: r }: R): string {
  const [n1, n2] = [p.start_level!, p.end_level!];
  const seen =
    r.region === "visible"
      ? `${colourName(r.wavelength)} light`
      : `${r.region}, which nobody can see`;
  const photon = `${num(r.photon_energy)} eV`;
  const wave = `${num(r.wavelength)} nm: ${seen}`;
  return r.kind === "emission"
    ? `The electron falls from level ${n1} to level ${n2} and the atom gives off a photon. It carries the ${photon} between the two levels, so its wavelength is ${wave}.`
    : `The electron jumps from level ${n1} up to level ${n2} if a photon with exactly ${photon} arrives. That is a wavelength of ${wave}. Any other photon that lifts it to another level has another colour.`;
}

export const levels: KitModule<R> = {
  groups: [
    {
      legend: "The electron's jump",
      fields: [
        spec(S, "start_level", "Level it starts in", "", {
          slider: { min: 1, max: 7, step: 1 },
          letter: "n₁",
          plain: "Level 1 is the lowest, closest to the nucleus.",
        }),
        spec(S, "end_level", "Level it ends in", "", {
          slider: { min: 1, max: 7, step: 1 },
          letter: "n₂",
          plain: "Lower than the start gives off light; higher takes light in.",
        }),
      ],
    },
  ],
  tryThis: [
    "Four jumps down to level 2 give light you can see. Find all of them.",
    "Jump from 2 to 1. Why can't you see this light?",
    "Turn a jump round. Is it the same colour?",
    "Which jump gives off the least energy that you can find?",
  ],
  before: "Choose two levels, then run. The atom and its light appear here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Energy of the photon", value: r.photon_energy, unit: "eV" },
      { label: "Wavelength", value: r.wavelength, unit: "nm" },
      { label: "Frequency", value: r.frequency, unit: "× 10¹⁴ Hz" },
      { label: "Energy to free the electron", value: r.to_escape, unit: "eV" },
    ],
    how: "Exact formulas for hydrogen",
    about: { end_level: "Energy of the photon" },
  }),
  answer,
  marks: [
    {
      chart: "Energy of each level",
      phrase: /level \d+/,
      trace: "The jump",
      at: () => 0,
    },
    {
      chart: "Energy of each level",
      phrase: /(?:to|up to) level \d+/,
      trace: "The jump",
      at: () => 1,
    },
  ],
  charts: ({ lines, parameters: p, result: r }) => {
    const all = lines.find((l) => l.id === "series")!;
    const lower = Math.min(p.start_level!, p.end_level!);
    const line = (x: number, name: string, colour: string, width: number): Data => ({
      x: [x, x],
      y: [0, 1],
      name,
      mode: "lines",
      line: { color: colour, width },
    });
    const [low, high] = [Math.min(...all.x, r.wavelength), Math.max(...all.x, r.wavelength)];
    return [
      {
        tab: "Levels",
        title: "Energy of each level",
        data: [
          ...traces(lines, { levels: { kind: "dots", colour: COLOURS.blue } }),
          ...traces(lines, { jump: { kind: "line", colour: COLOURS.orange } }),
        ],
        layout: {
          xaxis: { title: { text: "Level n" }, range: [0.5, 10.5], dtick: 1 },
          yaxis: { title: { text: "Energy (eV)" }, range: [-14.5, 0.8] },
        },
        note: "0 eV is an electron that is just free. The levels crowd together below it.",
      },
      {
        tab: "Spectrum",
        title: `Lines of all jumps between level ${lower} and higher ones`,
        data: [
          ...all.x.map((x, k) => line(x, `Level ${all.y[k]} and ${lower}`, COLOURS.grey, 1.5)),
          line(r.wavelength, "This jump", INK, 4),
        ],
        layout: {
          xaxis: {
            title: { text: "Wavelength (nm)" },
            range: [low - 0.06 * (high - low), high + 0.06 * (high - low)],
          },
          yaxis: {
            title: { text: "" },
            visible: false,
            range: [0, 1.05],
            fixedrange: true,
          },
          showlegend: false,
        },
        note: "Each element has its own pattern of lines, so light from a star tells what it is made of. Hot gas gives off these lines; cool gas in front of a lamp takes the same ones out.",
      },
    ];
  },
  tables: ({ parameters: p, result: r }) => [
    {
      title: "The two levels (HL: Bohr's model)",
      columns: ["Start", "End"],
      rows: [
        ["Level n", p.start_level!, p.end_level!],
        ["Energy (eV)", r.start_energy, r.end_energy],
        ["Radius of the orbit (pm)", r.start_radius, r.end_radius],
        ["Speed on it (10⁶ m/s)", r.start_speed, r.end_speed],
      ],
    },
    {
      title: "The photon",
      columns: ["Value"],
      rows: [
        ["Energy (eV)", r.photon_energy],
        ["Energy (10⁻¹⁹ J)", r.photon_joules],
        ["Frequency (10¹⁴ Hz)", r.frequency],
        ["Wavelength (nm)", r.wavelength],
        ["Kind of light", r.region],
      ],
    },
  ],
};
