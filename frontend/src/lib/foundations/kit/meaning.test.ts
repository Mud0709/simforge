import { expect, it } from "vitest";

import { meaning } from "./meaning";

it("says what a result is and its unit, from the server's own descriptions", () => {
  // Photoelectric effect: the photon's energy is in eV, the light's frequency in 10¹⁴ Hz.
  expect(meaning("physics.foundations.quantum", "photoelectric.photon_energy")).toContain("eV");
  expect(meaning("physics.foundations.quantum", "photoelectric.frequency")).toContain("10¹⁴ Hz");
});

it("says nothing where the contract does, rather than something wrong", () => {
  expect(meaning("physics.foundations.quantum", "photoelectric.nothing")).toBe("");
  expect(meaning("physics.not_a_model", "speed")).toBe("");
});
