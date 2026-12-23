import { expect, it } from "vitest";

import { quantity } from "./quantity";

it.each([
  [0, "0 m"],
  [0.02088, "20.9 mm"],
  [1.312e-7, "131 ns"],
  [1, "1 m"],
  [999.9, "1 km"], // rounds to 1000 first
  [1e-3, "1 mm"],
  [-2.5e-6, "−2.5 μs"],
  [3e-16, "0.3 fm"],
])("%s", (v, text) => expect(quantity(v, text.slice(-1))).toBe(text));
