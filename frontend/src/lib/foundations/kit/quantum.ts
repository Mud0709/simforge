/** IB Foundations P28: photons, Compton scattering and matter waves (Physics E.2, HL). */
import { INK } from "@/lib/charts/ink";
import { spec } from "@/lib/fields";
import { num } from "@/lib/workspace/answers/words";
import { choice, COLOURS, traces } from "./build";
import type { ChartSpec, FormValues, KitModule, KitResponses } from "./types";

type R = KitResponses["physics.foundations.quantum"];
const S = "QuantumRequest";

function answer({ parameters: p, result: { photoelectric: e, compton: c, electrons: w } }: R) {
  if (e) {
    if (p.power === 0) return "The light is off. No photons arrive, so no electrons come out.";
    const costs = `getting out of the metal costs ${num(p.work_function!)} eV`;
    return e.emitted
      ? `Like particles here. Each photon brings ${num(e.photon_energy)} eV, and ${costs}. So the fastest electrons leave with ${num(e.max_energy!)} eV. Brighter light sets more of them free, but gives none of them more energy.`
      : `Like particles here. Each photon brings only ${num(e.photon_energy)} eV, but ${costs}. An electron takes in one photon at a time, so none gets out, however bright the light is.`;
  }
  if (c)
    return c.electron_angle === null
      ? `This photon flies straight on. It gives nothing away and keeps its wavelength of ${num(p.xray!)} pm.`
      : `Like a particle here. The photon hits an electron, gives it ${num(c.electron_energy)} keV and bounces off. It has less energy left, so its wavelength grows from ${num(p.xray!)} pm to ${num(c.new_wavelength, 4)} pm.`;
  const wave = `Even electrons act like waves here. After ${num(p.voltage!)} V their wavelength is ${num(w!.wavelength)} nm.`;
  return w!.angle === null
    ? `${wave} That is longer than the ${num(p.spacing!)} nm between the rows of atoms, so there is no angle where the waves from all rows arrive in step.`
    : `${wave} The rows of atoms send many of them to ${num(w!.angle)}°, where the waves from all rows arrive in step, as with light on a grating.`;
}

const on = (experiment: string) => (v: FormValues) => v.experiment === experiment;

export const quantum: KitModule<R> = {
  groups: [
    {
      legend: "The experiment",
      fields: [
        choice(
          S,
          "experiment",
          "What you do",
          {
            photoelectric: "Shine light on a metal",
            compton: "Bounce X-rays off electrons",
            electrons: "Shoot electrons at a crystal",
          },
          "The first two show light as particles, the third shows particles as waves.",
        ),
        {
          field: spec(S, "wavelength", "Wavelength of the light", "nm", {
            slider: { min: 100, max: 800, step: 5 },
            letter: "λ",
            plain: "Violet is 400, red is 700. Ultraviolet is shorter.",
          }),
          when: on("photoelectric"),
        },
        {
          field: spec(S, "work_function", "Work function of the metal", "eV", {
            slider: { min: 1.5, max: 6, step: 0.1 },
            letter: "Φ",
            plain: "What it costs an electron to get out. Sodium has 2.3, zinc 4.3.",
          }),
          when: on("photoelectric"),
        },
        {
          field: spec(S, "power", "Power of the light", "mW", {
            slider: { min: 0, max: 10, step: 0.5 },
            letter: "P",
            plain: "Brighter light has more photons, not stronger ones.",
          }),
          when: on("photoelectric"),
        },
        {
          field: spec(S, "xray", "Wavelength of the X-rays", "pm", {
            slider: { min: 1, max: 100, step: 1 },
            letter: "λ",
            plain: "1 pm is a thousandth of 1 nm.",
          }),
          when: on("compton"),
        },
        {
          field: spec(S, "scattering", "Angle the photon is turned by", "°", {
            slider: { min: 0, max: 180, step: 5 },
            letter: "θ",
            plain: "0° misses, 180° comes straight back.",
          }),
          when: on("compton"),
        },
        {
          field: spec(S, "voltage", "Voltage that speeds them up", "V", {
            slider: { min: 10, max: 300, step: 1 },
            letter: "V",
            plain: "More voltage makes faster electrons.",
          }),
          when: on("electrons"),
        },
        {
          field: spec(S, "spacing", "Distance between rows of atoms", "nm", {
            slider: { min: 0.1, max: 0.5, step: 0.005 },
            letter: "d",
            plain: "On the surface of nickel it is 0.215.",
          }),
          when: on("electrons"),
        },
      ],
    },
  ],
  tryThis: (v) =>
    v.experiment === "compton"
      ? [
          "At which angle does the photon lose the most?",
          "Use X-rays of 100 pm. Is the wavelength still longer by the same amount?",
          "Why does nobody notice this with visible light, 500,000 pm?",
        ]
      : v.experiment === "electrons"
        ? [
            "Four times the voltage: what happens to the wavelength?",
            "Lower the voltage until the maximum disappears.",
            "In 1927 Davisson and Germer measured 50° with 54 V. How close is the formula?",
          ]
        : [
            "Raise the wavelength until no electron gets out.",
            "Use red light of 650 nm and 10 mW. Does more light help?",
            "Double the power. What changes, and what doesn't?",
            "Which wavelength do you need for zinc, 4.3 eV?",
          ],
  before: "Choose an experiment, then run it. It appears here.",
  readings: ({ parameters: p, result: { photoelectric: e, compton: c, electrons: w } }) => ({
    items: e
      ? [
          { label: "Energy of a photon", value: e.photon_energy, unit: "eV" },
          {
            label: "Energy of the fastest electrons",
            value: p.power === 0 ? "the light is off" : (e.max_energy ?? "none get out"),
            unit: e.max_energy === null || p.power === 0 ? undefined : "eV",
          },
          { label: "Threshold frequency", value: e.threshold_frequency, unit: "× 10¹⁴ Hz" },
          { label: "Photons a second", value: e.photons, unit: "× 10¹⁵" },
        ]
      : c
        ? [
            { label: "Wavelength afterwards", value: c.new_wavelength, unit: "pm" },
            { label: "Longer by", value: c.shift, unit: "pm" },
            { label: "Energy of the electron", value: c.electron_energy, unit: "keV" },
            {
              label: "Angle of the electron",
              value: c.electron_angle ?? "stays",
              unit: c.electron_angle === null ? undefined : "°",
            },
          ]
        : [
            { label: "Wavelength of an electron", value: w!.wavelength, unit: "nm" },
            {
              label: "Angle of the maximum",
              value: w!.angle ?? "none",
              unit: w!.angle === null ? undefined : "°",
            },
            { label: "Speed", value: w!.speed, unit: "× 10⁶ m/s" },
            { label: "Momentum", value: w!.momentum, unit: "× 10⁻²⁴ kg m/s" },
          ],
    how: "Exact formulas",
    about: { power: "Photons a second" },
  }),
  answer,
  marks: [
    {
      chart: "Energy of the fastest electrons",
      phrase: /leave with [\d.,]+ eV/,
      trace: "This light",
      at: () => 0,
    },
    {
      chart: "Wavelength after the collision",
      phrase: /to [\d.,]+ pm/,
      trace: "This run",
      at: () => 0,
    },
    {
      chart: "Wavelength of the electrons",
      phrase: /wavelength is [\d.,]+ nm/,
      trace: "This run",
      at: () => 0,
    },
  ],
  charts: ({
    lines,
    parameters: p,
    result: { photoelectric: e, compton: c, electrons: w },
  }): ChartSpec[] => {
    if (e)
      return [
        {
          tab: "Energy",
          title: "Energy of the fastest electrons",
          data: traces(lines, {
            back: { kind: "line", colour: COLOURS.grey, dash: "dot" },
            fastest: { kind: "line", colour: COLOURS.orange },
            here: { kind: "dots", colour: INK },
          }),
          layout: {
            xaxis: { title: { text: "Frequency (10¹⁴ Hz)" }, rangemode: "tozero" },
            yaxis: { title: { text: "Energy (eV)" } },
          },
          note: `The slope is Planck's constant for every metal. Continued backwards, the line meets the energy axis at −${num(p.work_function!)} eV, the work function.`,
        },
      ];
    if (c)
      return [
        {
          tab: "Wavelength",
          title: "Wavelength after the collision",
          data: traces(lines, {
            old: { kind: "line", colour: COLOURS.grey, dash: "dash" },
            by_angle: { kind: "line", colour: COLOURS.orange },
            here: { kind: "dots", colour: INK },
          }),
          layout: {
            xaxis: { title: { text: "Angle the photon is turned by (°)" }, dtick: 45 },
            yaxis: { title: { text: "Wavelength (pm)" } },
          },
          note: "The gain depends only on the angle, and is 4.85 pm at most.",
        },
      ];
    const xaxis = { title: { text: "Voltage (V)" } };
    return [
      {
        tab: "Wavelength",
        title: "Wavelength of the electrons",
        data: traces(lines, {
          by_voltage: { kind: "line", colour: COLOURS.blue },
          here: { kind: "dots", colour: INK },
        }),
        layout: { xaxis, yaxis: { title: { text: "Wavelength (nm)" }, rangemode: "tozero" } },
        note: "λ = h ÷ p: the faster the electron, the shorter its wave.",
      },
      ...(w!.angle === null
        ? []
        : [
            {
              tab: "Angle",
              title: "Angle of the first maximum",
              data: traces(lines, {
                angles: { kind: "line", colour: COLOURS.orange },
                here_angle: { kind: "dots", colour: INK },
              }),
              layout: {
                xaxis,
                yaxis: { title: { text: "Angle (°)" }, range: [0, 92] },
              },
              note: "Below some voltage the wave is longer than the gap between the rows, and there is no maximum.",
            } satisfies ChartSpec,
          ]),
    ];
  },
  tables: ({ result: { photoelectric: e, compton: c, electrons: w } }) =>
    e
      ? [
          {
            title: "Light and electrons",
            columns: ["Value"],
            rows: [
              ["Frequency of the light (10¹⁴ Hz)", e.frequency],
              ["Energy of a photon (eV)", e.photon_energy],
              ["Photons a second (10¹⁵)", e.photons],
              ["Threshold frequency (10¹⁴ Hz)", e.threshold_frequency],
              ["Longest wavelength that works (nm)", e.threshold_wavelength],
              ["Energy of the fastest electrons (eV)", e.max_energy ?? "none get out"],
              ["Voltage that stops them (V)", e.stopping_voltage ?? "none get out"],
              ["Their speed (10⁶ m/s)", e.max_speed ?? "none get out"],
            ],
          },
        ]
      : c
        ? [
            {
              title: "The photon",
              columns: ["Before", "After"],
              rows: [
                ["Wavelength (pm)", c.new_wavelength - c.shift, c.new_wavelength],
                ["Energy (keV)", c.energy_before, c.energy_after],
              ],
            },
            {
              title: "The electron",
              columns: ["Value"],
              rows: [
                ["Kinetic energy (keV)", c.electron_energy],
                ["Angle, to the other side (°)", c.electron_angle ?? "stays at rest"],
              ],
            },
          ]
        : [
            {
              title: "The electrons",
              columns: ["Value"],
              rows: [
                ["Speed (10⁶ m/s)", w!.speed],
                ["Momentum (10⁻²⁴ kg m/s)", w!.momentum],
                ["Wavelength (nm)", w!.wavelength],
                ["Angle of the first maximum (°)", w!.angle ?? "none"],
              ],
            },
          ],
};
