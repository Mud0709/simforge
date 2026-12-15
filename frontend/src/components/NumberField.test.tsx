import { fireEvent, render, screen } from "@testing-library/react";

import type { NumericFieldSpec } from "@/lib/fields";

import { NumberField } from "./NumberField";

const FIELD = { name: "mass", label: "Mass", unit: "kg" } as unknown as NumericFieldSpec;
const RANGE = { min: 0.1, max: 10, step: 0.1 };

function setup(value: string, range?: typeof RANGE) {
  const onChange = vi.fn();
  render(
    <NumberField field={FIELD} value={value} error={null} onChange={onChange} range={range} />,
  );
  return onChange;
}

describe("NumberField slider", () => {
  it("has no slider unless a range is given", () => {
    setup("1");
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("shows the typed value on the slider and is named apart from the text box", () => {
    setup("2.5", RANGE);
    expect(screen.getByRole("slider", { name: "Slider for mass" })).toHaveValue("2.5");
    // The text box keeps its own label, so /^Mass/ finds exactly one control.
    expect(screen.getAllByLabelText(/^Mass/)).toHaveLength(1);
  });

  it("pins the slider to its end for a typed value outside the range (text box unchanged)", () => {
    setup("50", RANGE);
    expect(screen.getByRole("slider")).toHaveValue("10");
    expect(screen.getByLabelText(/^Mass/)).toHaveValue("50");
  });

  it("moving the slider changes the field value", () => {
    const onChange = setup("1", RANGE);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "3.2" } });
    expect(onChange).toHaveBeenCalledWith("3.2");
  });

  it("an empty or invalid text value leaves the slider at its minimum", () => {
    setup("abc", RANGE);
    expect(screen.getByRole("slider")).toHaveValue("0.1");
  });
});
