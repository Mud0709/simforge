import { render } from "@testing-library/react";

import { ECONOMICS, MATHS, PHYSICS, PHYSICS_LAB } from "@/lib/nav/foundations";
import { ModuleFigure } from "./ModuleFigure";

const pages = [...PHYSICS, ...PHYSICS_LAB, ...ECONOMICS, ...MATHS].map((m) => m.href);

it.each(pages)("%s has a drawing, with no broken coordinates", (href) => {
  const { container } = render(<ModuleFigure of={href} />);
  expect(container.querySelector("svg")!.childElementCount).toBeGreaterThan(0);
  expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
});

it("gives every page a drawing of its own", () => {
  const drawn = pages.map((of) => render(<ModuleFigure of={of} />).container.innerHTML);
  expect(new Set(drawn).size).toBe(pages.length);
});
