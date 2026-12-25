/** IB Foundations P23: fusion, stars and the Hertzsprung-Russell diagram (Physics E.5). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { COLOURS, compact, traces, whole } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.stars"];
const S = "StarsRequest";
export const KIND = {
  main_sequence: "a main sequence star",
  giant: "a giant",
  supergiant: "a supergiant",
  white_dwarf: "a white dwarf",
  none: "not a common kind of star",
};
const years = (gyr: number) =>
  gyr >= 1 ? `${num(gyr, 2)} billion years` : `${num(gyr * 1000, 2)} million years`;

function answer({ parameters: p, result: r }: R): string {
  const giant = r.region === "giant" && p.temperature! < 5500 ? "a red giant" : KIND[r.region];
  const same = Math.abs(r.radius - 1) < 0.005;
  const size = same
    ? "Its light and temperature make it as large as the Sun"
    : `Its light and temperature give it ${whole(r.radius)} times the Sun's radius`;
  const where = `${num(r.distance_ly)} light years away`;
  const life =
    r.lifetime !== null
      ? ` It turns hydrogen into helium and can do so for about ${years(r.lifetime)}.`
      : r.region === "white_dwarf"
        ? " Fusion has ended there, and it slowly cools."
        : r.region === "none"
          ? ""
          : " It has used up the hydrogen in its core.";
  return `This is ${giant}. ${size}. It is ${where}.${life}`;
}

const REGION = "rgba(100, 116, 139, 0.16)";

export const stars: KitModule<R> = {
  groups: [
    {
      legend: "What its light says",
      fields: [
        spec(S, "temperature", "Surface temperature", "K", {
          slider: { min: 2500, max: 40000, step: 100 },
          letter: "T",
          plain: "The colour shows it: 3000 K is red, 6000 K yellow-white, 20,000 K blue.",
        }),
        spec(S, "luminosity", "Luminosity", "× the Sun's", {
          slider: null,
          choices: [
            { label: "0.001", value: 0.001 },
            { label: "1", value: 1 },
            { label: "100", value: 100 },
            { label: "10,000", value: 10000 },
          ],
          letter: "L",
          plain: "All the light it gives off, compared with the Sun.",
        }),
      ],
    },
    {
      legend: "How far away",
      fields: [
        spec(S, "parallax", "Parallax", "arcseconds", {
          slider: { min: 0.01, max: 0.8, step: 0.01 },
          letter: "p",
          plain: "How far it shifts to each side while Earth circles the Sun.",
        }),
      ],
    },
  ],
  tryThis: [
    "Betelgeuse: 3600 K, luminosity 100000 and a parallax of 0.006. How large is it?",
    "Sirius B: 25000 K, luminosity 0.056 and a parallax of 0.38. Compare it with Earth, 6370 km.",
    "Keep the Sun's temperature and choose a luminosity of 100. What changes besides the size?",
    "No star shows a parallax as large as 1. What does that say about our nearest neighbour?",
  ],
  before: "Describe a star's light, then run. The star appears here beside the Sun.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Radius", value: r.radius, unit: "× the Sun's" },
      { label: "Distance", value: r.distance, unit: "pc" },
      { label: "Wavelength it shines most in", value: r.peak_wavelength, unit: "nm" },
      { label: "Mass turned into light", value: r.mass_lost, unit: "× 10⁹ kg/s" },
    ],
    how: "Exact formulas for a black body",
    about: { luminosity: ["Radius", "Mass turned into light"] },
  }),
  answer,
  marks: [
    {
      chart: "Hertzsprung-Russell diagram",
      phrase: /^This is [^.]+/,
      trace: "This star",
      at: () => 0,
    },
  ],
  charts: ({ lines }) => {
    const name = (text: string, t: number, l: number) => ({
      text,
      x: Math.log10(t),
      y: Math.log10(l),
      showarrow: false,
      font: { size: 12 },
    });
    return [
      {
        tab: "H-R diagram",
        title: "Hertzsprung-Russell diagram",
        data: traces(lines, {
          main: { kind: "area", colour: "rgba(37, 99, 235, 0.22)" },
          giants: { kind: "area", colour: "rgba(234, 88, 12, 0.22)" },
          supers: { kind: "area", colour: "rgba(220, 38, 38, 0.16)" },
          dwarfs: { kind: "area", colour: REGION },
          strip: { kind: "area", colour: "rgba(147, 51, 234, 0.16)" },
          "radius_0.01": { kind: "line", colour: COLOURS.grey, dash: "dot" },
          radius_1: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          radius_100: { kind: "line", colour: COLOURS.grey, dash: "dot" },
          sun: { kind: "dots", colour: "#eab308" },
          star: { kind: "dots", colour: INK },
        }),
        layout: {
          xaxis: {
            title: { text: "Surface temperature (K)" },
            type: "log",
            range: [Math.log10(50000), Math.log10(1900)],
            tickvals: [3000, 5000, 10000, 20000, 40000],
            ticktext: ["3000", "5000", "10,000", "20,000", "40,000"],
          },
          yaxis: {
            title: { text: "Luminosity (Sun = 1)" },
            type: "log",
            range: [-5.2, 6.6],
            dtick: 2,
            exponentformat: "power",
          },
          showlegend: false,
          annotations: [
            name("main sequence", 13000, 300),
            name("red giants", 4200, 160),
            name("supergiants", 18000, 1e5),
            name("white dwarfs", 8800, 0.006),
            name("instability strip", 7300, 330),
            name("0.01 R☉", 38000, 2),
            name("1 R☉", 41000, 2.5e4),
            name("100 R☉", 2850, 8000),
            name("Sun", 5772, 0.06),
          ],
        },
        note: "Hot stars are on the left. Stars on one dotted line have the same radius: 0.01, 1 and 100 times the Sun's. The regions are rough outlines.",
      },
    ];
  },
  tables: ({ result: r }) => [
    {
      title: "The star",
      columns: ["Value"],
      rows: [
        ["Radius (× the Sun's)", r.radius],
        ["Radius (km)", r.radius_km],
        ["Power of its light", `${compact(r.power)} W`],
        ["Wavelength it shines most in (nm)", r.peak_wavelength],
        ["In the instability strip", r.in_strip ? "yes: such stars pulsate" : "no"],
      ],
    },
    {
      title: "Its distance",
      columns: ["Value"],
      rows: [
        ["Parsecs", r.distance],
        ["Light years", r.distance_ly],
        ["Astronomical units", r.distance_au],
        ["Brightness on Earth", `${compact(r.brightness)} W/m²`],
      ],
    },
    {
      title: "Its fusion (mass and lifetime are estimates)",
      columns: ["Value"],
      rows: [
        ["Mass turned into light each second (10⁹ kg)", r.mass_lost],
        [
          "Hydrogen fused each second (10⁹ kg)",
          r.hydrogen_fused ?? (r.region === "none" ? "not known from this" : "none in the core"),
        ],
        ["Mass (× the Sun's)", r.mass ?? "not known from this"],
        [
          "Time on the main sequence",
          r.lifetime !== null
            ? years(r.lifetime)
            : r.region === "none"
              ? "not known from this"
              : "over",
        ],
        ["What is left in the end", r.fate ?? "not known from this"],
      ],
    },
  ],
};
