/** Lessons of the IB physics pages about climate, atoms, nuclei and stars. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import type { LessonPlan } from "./types";

type Plan<K extends keyof KitResponses> = LessonPlan<KitResponses[K]>;

export const greenhouse: Plan<"physics.foundations.greenhouse"> = {
  offer: "See what keeps Earth from freezing, in 4 short steps.",
  steps: [
    {
      title: "Light in, heat out",
      settings: { absorbed: "0" },
      say:
        "This Earth has no greenhouse gases. Sunlight warms the ground. The warmer it gets, the more " +
        "infrared it sends out. At 255 K, which is −19 °C, as much goes out as comes in.",
      ask: "Now add greenhouse gases: set {e} to 78.",
      change: "absorbed",
      to: "78",
      reply: (r) =>
        "The gases take in infrared and send half of it back down. So the ground gets more and warms " +
        `up until it is in balance again, at ${num(r.result.surface_temperature)} K or 15 °C.`,
    },
    {
      title: "Why these gases",
      settings: { start_temperature: "288" },
      say:
        "Water vapour, CO₂, methane and N₂O absorb infrared because their molecules can swing at its " +
        "frequencies. They let sunlight through. This run starts at today’s 288 K, in balance.",
      ask: "Burn coal and oil: raise {e} a little, to 80.",
      change: "absorbed",
      to: "80",
      reply: (r) =>
        `The ground warms to ${num(r.result.surface_temperature, 4)} K, more than 1 K up. This is ` +
        "the enhanced greenhouse effect. The gas is the same as before; there is more of it.",
    },
    {
      title: "Snow and clouds",
      settings: { start_temperature: "288" },
      say:
        "The albedo {a} is the share of sunlight that is scattered back without warming anything. " +
        "Earth’s is 0.3, mostly because of clouds.",
      ask: "Imagine that much ice has melted. Lower {a} to 0.25.",
      change: "albedo",
      to: "0.25",
      reply: (r) =>
        `The dark sea takes in more light, and the ground ends at ${num(r.result.surface_temperature)} K. ` +
        "Really warming melts the ice, which warms further: a feedback this model leaves out.",
    },
    {
      title: "A weaker Sun",
      settings: {},
      say:
        "The solar constant {S} is what 1 m² gets when it faces the Sun. A globe has four times the " +
        "area of the disc that catches the light, so on average only {S} ÷ 4 arrives.",
      ask: "Move Earth to Mars: set {S} to 590.",
      change: "solar_constant",
      to: "590",
      reply: (r) =>
        `Even with Earth’s air it would settle at ${num(r.result.surface_temperature)} K, far below ` +
        "freezing. Power goes with T⁴, so less than half the light still gives 81% of the temperature.",
    },
  ],
};

export const levels: Plan<"physics.foundations.levels"> = {
  offer: "See how atoms make light of exact colours, in 4 short steps.",
  steps: [
    {
      title: "Only some energies",
      settings: {},
      say:
        "An electron in an atom can’t have just any energy. It sits on a ladder of levels. Here it " +
        "falls from level 3 to level 2, and the energy it loses leaves as one photon: red light.",
      ask: "Let it fall further. Start from level 4: set {n₁} to 4.",
      change: "start_level",
      to: "4",
      reply: (r) =>
        `A bigger fall gives a photon with more energy, so its wavelength is shorter: ` +
        `${num(r.result.wavelength)} nm, which is blue.`,
    },
    {
      title: "Light you can’t see",
      settings: {},
      say:
        "The jumps from levels 3 to 6 down to level 2 all give visible light. The gaps between " +
        "the levels aren’t equal: the lowest one is by far the largest.",
      ask: "Let the electron fall to the bottom: set {n₂} to 1.",
      change: "end_level",
      to: "1",
      reply: (r) =>
        `The photon carries ${num(r.result.photon_energy)} eV now. Its ${num(r.result.wavelength)} nm ` +
        "are ultraviolet, far beyond what an eye can see.",
    },
    {
      title: "Taking light in",
      settings: { start_level: "2", end_level: "3" },
      say:
        "This is the first jump turned round. The atom needs the same energy to go up, so it takes in " +
        "red light of exactly the same colour. White light that passed through the hot hydrogen around a star has a dark line there.",
      ask: "Lift the electron to level 5: set {n₂} to 5.",
      change: "end_level",
      to: "5",
      reply: (r) =>
        `That takes ${num(r.result.wavelength)} nm. Dark lines like these in starlight show which ` +
        "elements a star is made of.",
    },
    {
      title: "Getting free",
      settings: { start_level: "1", end_level: "2" },
      say:
        "HL: in hydrogen a level has {E} = −13.6 eV ÷ n². The minus sign says that the electron is " +
        "bound. From level 1 it would need 13.6 eV to get away.",
      ask: "How close to free is level 10? Set {n₂} to 10.",
      change: "end_level",
      to: "10",
      reply: (r) =>
        `${num(r.result.photon_energy, 4)} eV lift it there, almost all of the 13.6 eV. The higher ` +
        "levels crowd together just below 0.",
    },
  ],
};

export const goldFoil: Plan<"physics.foundations.gold_foil"> = {
  offer: "See how the nucleus was found, in 4 short steps.",
  steps: [
    {
      title: "Something small and heavy",
      settings: { offset: "100" },
      say:
        "In 1909 Geiger and Marsden shot alpha particles at a thin gold foil. Most flew almost straight " +
        "on. Even this one, 100 fm from the centre, turns by only 26°, and most pass far wider. So an " +
        "atom is nearly empty.",
      ask: "A few came back, which nobody expected. Aim close to the centre: set {b} to 5.",
      change: "offset",
      to: "5",
      reply: (r) =>
        `It is turned by ${num(r.result.angle)}°. Only a tiny, heavy, positive nucleus can push that ` +
        "hard. Rutherford worked that out in 1911.",
    },
    {
      title: "Closest approach (HL)",
      settings: { offset: "0" },
      say:
        "This particle flies straight at the centre. The push slows it down until all its kinetic " +
        "energy is electric potential energy. There it stops for a moment, and then it flies back.",
      ask: "Give it twice the energy: set {Eₖ} to 10.",
      change: "energy",
      to: "10",
      reply: (r) =>
        `It gets twice as close, to ${num(r.result.closest)} fm. The nucleus must be smaller than that.`,
    },
    {
      title: "Fewer protons",
      settings: {},
      say:
        "The push comes from the protons {Z}. Gold has 79 of them, and this particle is turned by " +
        "more than a right angle.",
      ask: "Give it only 13 protons, as many as aluminium has: set {Z} to 13.",
      change: "protons",
      to: "13",
      reply: (r) =>
        `Now it is turned by only ${num(r.result.angle)}°. The team tried several metals, and the ` +
        "numbers matched Rutherford’s idea each time.",
    },
    {
      title: "Touching the nucleus (HL)",
      settings: { offset: "0", energy: "20" },
      say:
        "The nucleus is drawn to scale: its radius is 1.2 fm × ∛{A}, or 7 fm for gold. At 20 MeV this " +
        "particle still turns round outside it.",
      ask: "Raise {Eₖ} to 30.",
      change: "energy",
      to: "30",
      meets: (_, r) => r.result.touches,
      reply:
        "It reaches the nucleus. There the strong nuclear force pulls on it, and the counted angles no " +
        "longer follow Rutherford’s formula. That is how the size of a nucleus was first measured.",
    },
  ],
};

export const fission: Plan<"physics.foundations.fission"> = {
  offer: "See what keeps a reactor steady, in 4 short steps.",
  steps: [
    {
      title: "One causes the next",
      settings: { rods: "0" },
      say:
        "A slow neutron splits a uranium-235 nucleus. That releases energy and 2 or 3 new neutrons, " +
        "which can split more nuclei: a chain reaction. Without control rods it grows fast.",
      ask: "Push the control rods in: set {r} to 50.",
      change: "rods",
      to: "50",
      reply: (r) =>
        `The rods absorb half of the neutrons. Now one fission causes only ${num(r.result.multiplication)} ` +
        "others on average, and the reaction dies out.",
    },
    {
      title: "Exactly one",
      settings: { rods: "25" },
      say:
        "With the rods at 25%, one fission causes 1.2 others. That sounds harmless, but after 12 " +
        "generations there are 9 times as many.",
      ask: "Find the steady setting: raise {r} to 37.5.",
      change: "rods",
      to: "37.5",
      meets: (_, r) => r.result.behaviour === "steady",
      reply:
        "On average exactly one neutron goes on, so the power stays the same. A reactor’s rods move a " +
        "little all the time to keep it there.",
    },
    {
      title: "Slow neutrons",
      settings: {},
      say:
        "New neutrons are very fast, and fast ones rarely split uranium-235. A moderator, often water, " +
        "slows them down in many small collisions.",
      ask: "Let more of them escape before they are slow. Set the neutrons that escape to 50.",
      change: "escaped",
      to: "50",
      reply: (r) =>
        `Only ${num(r.result.multiplication)} go on, and it dies out. A core has to be large enough: ` +
        "in a small one too many neutrons get away.",
    },
    {
      title: "Where the energy comes from",
      settings: { rods: "37.5" },
      say:
        "The pieces are lighter than the nucleus and neutron they came from. The missing mass became " +
        "energy, {E} = {m}c², about 173 MeV each time. Burning one carbon atom gives 4 eV.",
      ask: "Double the heat of this reactor: set {P} to 6000.",
      change: "power",
      to: "6000",
      reply: (r) =>
        `It would split ${num(r.result.fuel_per_day)} kg of uranium-235 a day. A coal power station ` +
        "of that size burns about 20,000 tonnes.",
    },
  ],
};

export const stars: Plan<"physics.foundations.stars"> = {
  offer: "Find out how large a dot in the sky is, in 4 short steps.",
  steps: [
    {
      title: "Colour is temperature",
      settings: {},
      say:
        "This star has the Sun’s temperature and gives as much light, so it is as large as the Sun. " +
        "In its core hydrogen fuses into helium. That pushes outwards against gravity.",
      ask: "Make it cooler, with the same light: set {T} to 3600.",
      change: "temperature",
      to: "3600",
      reply: (r) =>
        "A cooler surface gives less light from each square metre. To shine as brightly, the star has " +
        `to be ${num(r.result.radius)} times as large.`,
    },
    {
      title: "Giants",
      settings: { temperature: "3600" },
      say:
        "The H-R diagram sets luminosity against temperature. Most stars lie on one band, the main " +
        "sequence, where they fuse hydrogen. This one lies above it, where few stars are.",
      ask: "Give it far more light: set {L} to 100000.",
      change: "luminosity",
      to: "100000",
      reply: (r) =>
        `This is about Betelgeuse, ${num(r.result.radius)} times as wide as the Sun. In the Sun’s ` +
        "place it would reach beyond Mars.",
    },
    {
      title: "Small and hot",
      settings: { temperature: "25000", luminosity: "10000" },
      say:
        "Hot and bright: a heavy main sequence star. It burns its hydrogen so fast that it lasts " +
        "only some 14 million years.",
      ask: "Now a hot star with hardly any light: set {L} to 0.056.",
      change: "luminosity",
      to: "0.056",
      reply: (r) =>
        `A white dwarf, only ${num(r.result.radius_km, 2)} km in radius, about as large as Earth. It ` +
        "is what remains of a star like the Sun.",
    },
    {
      title: "How far away",
      settings: {},
      say:
        "While Earth circles the Sun, a near star seems to shift against the far ones. Half of that " +
        "shift is the parallax {p}. At 0.1 arcseconds the star is 1 ÷ 0.1 = 10 parsecs away.",
      ask: "Bring it as near as our closest neighbour: set {p} to 0.77.",
      change: "parallax",
      to: "0.77",
      reply: (r) =>
        `${num(r.result.distance)} parsecs, or ${num(r.result.distance_ly)} light years. The light ` +
        "you see left it more than four years ago.",
    },
  ],
};
