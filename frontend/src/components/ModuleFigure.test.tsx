import { render } from "@testing-library/react";

import { ECONOMICS, MATHS, PHYSICS, PHYSICS_LAB } from "@/lib/nav/foundations";
import { ModuleFigure } from "./ModuleFigure";

const pages = [...PHYSICS, ...PHYSICS_LAB, ...ECONOMICS, ...MATHS].map((m) => m.href);

it.each(pages)("%s has a drawing, with no broken coordinates", (href) => {
  const { container } = render(<ModuleFigure of={href} />);
  expect(container.querySelector("svg")!.childElementCount).toBeGreaterThan(0);
  expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
  // Under the pointer the main lines draw themselves, which counts on a length of 1 (motion.css).
  container.querySelectorAll(".fig-main").forEach((line) => {
    expect(line).toHaveAttribute("pathLength", "1");
  });
});

it("gives every page a drawing of its own", () => {
  const drawn = pages.map((of) => render(<ModuleFigure of={of} />).container.innerHTML);
  expect(new Set(drawn).size).toBe(pages.length);
});
