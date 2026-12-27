/**
 * `EquationsList` (roadmap 3.1, slice 4; plan D8): the equations a model states beside its
 * results, shared by the Economy Lab pages. Interface the builder must implement:
 * `components/EquationsList.tsx` exports `EquationsList({ equations })`, `equations` being the
 * API's `{ id, text, meaning }[]`. It renders a list with `aria-label="Equations"`, one
 * `<li data-testid="equation-<id>">` per equation, in the given order, showing the id, the
 * text exactly as sent (for a screen reader; `Maths` draws it beside that in proper notation) and
 * the meaning. Text is never interpreted as markup.
 */
import { render, screen, within } from "@testing-library/react";

import type { Equation } from "@/lib/api/client";
import { EquationsList } from "./EquationsList";

const SAMPLE: Equation[] = [
  { id: "E1", text: "Y_t = C_t + I_t + G_t + X - M_t", meaning: "Output equals total spending." },
  { id: "E5", text: "Y* = A / (1 - b),  k = 1 / (1 - b)", meaning: "The steady state and k." },
  { id: "E6", text: "e_t = size·ρ^(t - s) for t ≥ s, 0 before s", meaning: "The shock path." },
];

describe("EquationsList", () => {
  it("lists every equation in the order given, each with its id, text and meaning", () => {
    render(<EquationsList equations={SAMPLE} />);
    const list = screen.getByRole("list", { name: "Equations" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    SAMPLE.forEach((e, i) => {
      const item = items[i]!;
      expect(item).toBe(screen.getByTestId(`equation-${e.id}`));
      expect(item).toHaveTextContent(e.id);
      expect(item).toHaveTextContent(e.meaning);
      // textContent, not the whitespace-normalised matcher: the text is shown exactly as sent
      // (Greek letters, the middle dot, ≥ and the double space of E5 included).
      expect(item.textContent).toContain(e.text);
    });
  });

  it("shows equation text as plain text, never as markup", () => {
    const { container } = render(
      <EquationsList
        equations={[{ id: "X1", text: "a < b & <b>c</b>", meaning: "<i>not italic</i>" }]}
      />,
    );
    expect(container.querySelector("b")).toBeNull();
    const item = screen.getByTestId("equation-X1");
    expect(item.textContent).toContain("a < b & <b>c</b>");
    expect(item.textContent).toContain("<i>not italic</i>");
  });

  it("renders no equation items for an empty list", () => {
    render(<EquationsList equations={[]} />);
    expect(screen.queryAllByRole("listitem")).toEqual([]);
  });
});
