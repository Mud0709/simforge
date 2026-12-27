import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Letters } from "./Letters";
import { Maths } from "./Maths";
import { typed } from "./typed.fixture";

describe("Maths", () => {
  it("puts the numerator over the denominator, under a root that covers both", () => {
    const { container } = render(<Maths text="v = √(2E ÷ m)" whole />);
    const parts = container.querySelectorAll(".root > .root-in > .frac > span");
    expect([...parts].map((p) => p.textContent)).toEqual(["2E", "m"]);
  });

  it("gives a screen reader the typed line once", () => {
    const { container } = render(<Maths text="v = √(2E ÷ m)" whole />);
    expect(typed(container)).toBe("v = √(2E ÷ m)");
    expect(container.querySelector(".maths > :not(.sr-only)")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("leaves a sentence without a formula exactly as it is", () => {
    const { container } = render(<Maths text="It falls at 1.02 cm/s and/or stops." />);
    expect(container.innerHTML).toBe("It falls at 1.02 cm/s and/or stops.");
  });

  it("raises a power to the top of a tall bracket", () => {
    const { container } = render(<Maths text="π(d ÷ 2)²" whole />);
    expect(container.querySelector(".tall + sup.high")).toHaveTextContent("2");
  });

  it("never reads text as markup", () => {
    const { container } = render(<Maths text="<b>a</b> ÷ 2" whole />);
    expect(container.querySelector("b")).toBeNull();
  });

  it("keeps a lesson's own letters, in their colours, inside the fraction", () => {
    const { container } = render(
      <Letters text="The current is {I} = {V} ÷ {R}." tones={{ V: "blue" }} />,
    );
    expect(container.querySelector(".frac .letter")).toHaveAttribute("data-tone", "blue");
    expect(screen.getByText("The current is I = V ÷ R.")).toHaveClass("sr-only");
  });

  it("keeps what was typed without a space on one line", () => {
    const { container } = render(<Maths text="It becomes kinetic energy, ½mv², at once." />);
    const kept = container.querySelector(".together");
    expect(kept?.querySelector(".frac")).not.toBeNull();
    expect(kept?.textContent).toBe("12mv²,");
  });
});
