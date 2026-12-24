import { expect, it } from "vitest";

import { flatRows, takeRows } from "./rows";

it("names a row's settings by its number and gives the rows back", () => {
  const blocks = [
    { mass: "1", v0: "2" },
    { mass: "3", v0: "-1" },
  ];
  const flat = { ...flatRows("b", blocks), restitution: "1" };
  expect(flat).toEqual({
    "b1-mass": "1",
    "b1-v0": "2",
    "b2-mass": "3",
    "b2-v0": "-1",
    restitution: "1",
  });
  expect(takeRows("b", flat)).toEqual([blocks, { restitution: "1" }]);
});
