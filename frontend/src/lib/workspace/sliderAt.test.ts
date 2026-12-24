import { expect, it } from "vitest";

import { sliderAt } from "./slider";

it("fills the track in proportion to where the value lies between the ends", () => {
  expect(sliderAt(45, 0, 90)).toEqual({ "--at": 0.5 });
  expect(sliderAt(5, 5, 85)).toEqual({ "--at": 0 });
  expect(sliderAt(85, 5, 85)).toEqual({ "--at": 1 });
});

it("stays empty when there is nowhere to slide", () => {
  expect(sliderAt(0, 0, 0)).toEqual({ "--at": 0 });
});
