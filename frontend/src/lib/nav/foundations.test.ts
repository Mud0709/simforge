import { expect, it } from "vitest";

import { ECONOMICS, ECONOMICS_THEMES, modulesOf, PHYSICS, PHYSICS_THEMES } from "./foundations";

it.each([
  [PHYSICS, PHYSICS_THEMES],
  [ECONOMICS, ECONOMICS_THEMES],
] as const)("lists every page under exactly one part of the syllabus", (modules, themes) => {
  const listed = themes.flatMap((t) => modulesOf(t, modules).map((m) => m.href));
  expect(listed.toSorted()).toEqual(modules.map((m) => m.href).toSorted());
});
