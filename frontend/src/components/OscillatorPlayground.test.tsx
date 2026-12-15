import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OscillatorPlayground } from "./OscillatorPlayground";

const props = { mass: 1, stiffness: 25, damping: 0.5, onKnob: vi.fn(), onSet: vi.fn() };

describe("OscillatorPlayground", () => {
  it("names the three knobs in plain words with units, and the verdict in words", () => {
    render(<OscillatorPlayground {...props} />);
    expect(screen.getByLabelText(/Spring stiffness/)).toBeInTheDocument();
    expect(screen.getByLabelText(/The block's mass/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Friction/)).toBeInTheDocument();
    expect(screen.getByText("It swings and slowly dies down.")).toBeInTheDocument();
  });

  it("shows the computed check from the run, in plain words", () => {
    render(<OscillatorPlayground {...props} check={{ displacement: 2.7e-10, energy: 1.4e-11 }} />);
    expect(screen.getByText("2.7e-10")).toBeInTheDocument();
    expect(screen.getByText("1.4e-11")).toBeInTheDocument();
  });

  it("passes a picked set of settings up", async () => {
    const onSet = vi.fn();
    render(<OscillatorPlayground {...props} onSet={onSet} />);
    const { default: userEvent } = await import("@testing-library/user-event");
    await userEvent.click(screen.getByRole("button", { name: /Car suspension/ }));
    expect(onSet).toHaveBeenCalledWith({ mass: 1.5, spring_constant: 60, damping_coefficient: 12 });
  });

  it("shows rounded numbers: w0 = 5 rad/s and a halving time of 2.8 s, not long decimals", () => {
    render(<OscillatorPlayground {...props} />);
    expect(document.body.textContent).toContain("5");
    expect(screen.getByText(/half their height about every 2\.8 seconds/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d\.\d{6,}/);
  });

  it("says it does not swing with too much friction, and renders nothing for invalid inputs", () => {
    const { rerender, container } = render(<OscillatorPlayground {...props} damping={20} />);
    expect(screen.getByText("It does not swing.")).toBeInTheDocument();
    rerender(<OscillatorPlayground {...props} mass={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});
