import { render } from "@testing-library/react";

import { MENUS } from "@/lib/nav/menus";
import { LabFigure } from "./LabFigure";

// What SiteNav and the home page ask for: topics, the IB menu's links, and the three labs.
const names = [
  ...MENUS.flatMap((m) =>
    m.groups.length === 1 ? m.groups[0]!.links.map((l) => l.label) : m.groups.map((g) => g.heading),
  ),
  ...MENUS.slice(0, 3).map((m) => m.label),
];

it.each(names)("%s has a drawing, with no broken coordinates", (name) => {
  const { container } = render(<LabFigure of={name} />);
  expect(container.querySelector("svg")!.childElementCount).toBeGreaterThan(0);
  expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
});
