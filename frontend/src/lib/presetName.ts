/** Ids whose words need more than spaces between them. */
const SPECIAL: Record<string, string> = {
  norway: "Norway (real)",
  united_kingdom: "United Kingdom (real)",
  brazil: "Brazil (real)",
  south_africa: "South Africa (real)",
  on_the_moon: "on the Moon",
  leo_satellite: "satellite in low orbit",
  he_ar_mixture: "helium and argon",
  eccentric_0_7: "eccentric (e = 0.7)",
  newtons_cradle: "Newton's cradle",
  earth_sun: "Earth and Sun",
  earth_moon: "Earth and Moon",
  halley: "Halley's comet",
  pi_billiard_1: "pi billiard, 1 : 1",
  pi_billiard_100: "pi billiard, 1 : 100",
  pi_billiard_10000: "pi billiard, 1 : 10,000",
  pi_billiard_1000000: "pi billiard, 1 : 1,000,000",
  moon_round_earth: "Moon round Earth",
  earth_round_sun: "Earth round Sun",
  earth_moon_line: "Earth to Moon line",
  sun_earth_line: "Sun to Earth line",
};

/** A preset's button text, from its id. */
export const presetName = (id: string) => SPECIAL[id] ?? id.replaceAll("_", " ");
