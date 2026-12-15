import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OscillatorPlayground } from "./OscillatorPlayground";

const props = { mass: 1, stiffness: 25, damping: 0.5, onKnob: vi.fn() };

describe("OscillatorPlayground", () => {
  it("names the three knobs in plain words with units, and the verdict in words", () => {
    render(<OscillatorPlayground {...props} />);
    expect(screen.getByLabelText(/How stiff the spring is/)).toBeInTheDocument();
    expect(screen.getByLabelText(/How heavy the block is/)).toBeInTheDocument();
    expect(screen.getByLabelText(/How much friction/)).toBeInTheDocument();
    expect(screen.getByText("Swings, then fades")).toBeInTheDocument();
  });

  it("shows rounded numbers: w0 = 5 rad/s and a halving time of 2.8 s, not long decimals", () => {
    render(<OscillatorPlayground {...props} />);
    expect(document.body.textContent).toContain("5");
    expect(screen.getByText(/halves about every 2\.8 s/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d\.\d{6,}/);
  });

  it("says too much friction does not swing, and renders nothing for invalid inputs", () => {
    const { rerender, container } = render(<OscillatorPlayground {...props} damping={20} />);
    expect(screen.getByText("Too much friction to swing")).toBeInTheDocument();
    rerender(<OscillatorPlayground {...props} mass={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});
