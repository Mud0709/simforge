import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import type { NumericFieldSpec } from "@/lib/fields";
import { KEY_COMMIT_MS, LiveNumber, type LiveRange, stepValue } from "./LiveNumber";

// A field like the oscillator's mass: the contract allows 1e-6 to 1e6 kg, far wider than the
// page's range.
const MASS: NumericFieldSpec = {
  name: "mass",
  label: "Mass",
  unit: "kg",
  description: "Mass on the spring.",
  default: 1,
  min: 1e-6,
  max: 1e6,
};
const LINEAR: LiveRange = { scale: "linear", min: 0, max: 20, step: 0.1 };
const LOG: LiveRange = { scale: "log", min: 0.1, max: 10, stepsPerDecade: 10 };

function Harness({
  range,
  start,
  onCommit,
}: {
  range: LiveRange;
  start: string;
  onCommit: (v: string) => void;
}) {
  const [value, setValue] = useState(start);
  return (
    <p>
      A{" "}
      <LiveNumber
        field={MASS}
        value={value}
        range={range}
        unitWords="kilograms"
        onChange={setValue}
        onCommit={onCommit}
      />{" "}
      mass.
    </p>
  );
}

describe("stepValue", () => {
  it("steps a linear scale by its step, without float noise", () => {
    // 0.2 + 0.1 is 0.30000000000000004 in floating point; the result must be exactly 0.3.
    expect(stepValue(LINEAR, 0.2, 1)).toBe(0.3);
    expect(stepValue(LINEAR, 0.5, -3)).toBe(0.2);
  });

  it("snaps a typed value that is off the grid before stepping", () => {
    // 0.537 lies between grid points 0.5 and 0.6; it snaps to 0.5, then one step gives 0.6.
    expect(stepValue(LINEAR, 0.537, 1)).toBe(0.6);
  });

  it("clamps to the page range", () => {
    expect(stepValue(LINEAR, 19.95, 5)).toBe(20);
    expect(stepValue(LINEAR, 0.1, -5)).toBe(0);
  });

  it("steps a log scale by tenths of a decade", () => {
    // 10 steps per decade: one step multiplies by 10^0.1 = 1.2589…; to 2 s.f. 1 → 1.3.
    expect(stepValue(LOG, 1, 1)).toBe(1.3);
    // Ten steps from 1 is exactly one decade.
    expect(stepValue(LOG, 1, 10)).toBe(10);
    expect(stepValue(LOG, 1, -10)).toBe(0.1);
  });

  it("starts a log scale from its minimum when the value is not positive", () => {
    expect(stepValue(LOG, 0, 1)).toBe(0.13);
  });
});

describe("LiveNumber", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is a slider named after the field, with its value and unit for screen readers", () => {
    render(<Harness range={LOG} start="1.0" onCommit={() => {}} />);
    const s = screen.getByRole("slider", { name: "Mass" });
    expect(s).toHaveAttribute("aria-valuenow", "1");
    expect(s).toHaveAttribute("aria-valuemin", "0.1");
    expect(s).toHaveAttribute("aria-valuemax", "10");
    expect(s).toHaveAttribute("aria-valuetext", "1.0 kilograms");
    expect(s.textContent).toBe("1.0\u00a0kg");
  });

  it("steps with arrow keys and commits once after the keys stop", () => {
    const onCommit = vi.fn();
    render(<Harness range={LINEAR} start="0.5" onCommit={onCommit} />);
    const s = screen.getByRole("slider", { name: "Mass" });
    fireEvent.keyDown(s, { key: "ArrowRight" });
    fireEvent.keyDown(s, { key: "ArrowRight" });
    fireEvent.keyDown(s, { key: "ArrowLeft" });
    expect(s).toHaveAttribute("aria-valuenow", "0.6");
    expect(onCommit).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(KEY_COMMIT_MS));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("0.6");
  });

  it("takes ten steps with Shift or Page keys, and jumps to the ends with Home and End", () => {
    render(<Harness range={LINEAR} start="1.0" onCommit={() => {}} />);
    const s = screen.getByRole("slider", { name: "Mass" });
    fireEvent.keyDown(s, { key: "ArrowUp", shiftKey: true });
    expect(s).toHaveAttribute("aria-valuenow", "2");
    fireEvent.keyDown(s, { key: "PageDown" });
    expect(s).toHaveAttribute("aria-valuenow", "1");
    fireEvent.keyDown(s, { key: "End" });
    expect(s).toHaveAttribute("aria-valuenow", "20");
    fireEvent.keyDown(s, { key: "Home" });
    expect(s).toHaveAttribute("aria-valuenow", "0");
  });

  it("keeps a typed value exactly, even off the grid and outside the page range", () => {
    const onCommit = vi.fn();
    render(<Harness range={LOG} start="1.0" onCommit={onCommit} />);
    fireEvent.keyDown(screen.getByRole("slider", { name: "Mass" }), { key: "Enter" });
    const box = screen.getByRole("textbox", { name: "Mass (kg), exact value" });
    // 123.456 kg is inside the contract (≤ 1e6) but above the page range (≤ 10).
    fireEvent.change(box, { target: { value: "123.456" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("123.456");
    const s = screen.getByRole("slider", { name: "Mass" });
    expect(s).toHaveAttribute("aria-valuetext", "123.456 kilograms");
    expect(s).toHaveFocus();
  });

  it("refuses a typed value the contract does not allow, keeping the old value", () => {
    const onCommit = vi.fn();
    render(<Harness range={LOG} start="1.0" onCommit={onCommit} />);
    fireEvent.keyDown(screen.getByRole("slider", { name: "Mass" }), { key: "Enter" });
    const box = screen.getByRole("textbox", { name: "Mass (kg), exact value" });
    fireEvent.change(box, { target: { value: "-2" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent("Must be ≥ 0.000001");
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.getByRole("slider", { name: "Mass" })).toHaveAttribute("aria-valuenow", "1");
  });

  it("drags four pixels a step and commits once on release", () => {
    const onCommit = vi.fn();
    render(<Harness range={LINEAR} start="1.0" onCommit={onCommit} />);
    const s = screen.getByRole("slider", { name: "Mass" });
    fireEvent.pointerDown(s, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(s, { clientX: 112, pointerId: 1 }); // 3 steps
    fireEvent.pointerMove(s, { clientX: 120, pointerId: 1 }); // 5 steps
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.pointerUp(s, { clientX: 120, pointerId: 1 });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("1.5");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("opens the box for an exact value on a tap without movement", () => {
    render(<Harness range={LINEAR} start="1.0" onCommit={() => {}} />);
    const s = screen.getByRole("slider", { name: "Mass" });
    fireEvent.pointerDown(s, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(s, { clientX: 102, pointerId: 1 }); // under one step: still a tap
    fireEvent.pointerUp(s, { clientX: 102, pointerId: 1 });
    expect(screen.getByRole("textbox", { name: "Mass (kg), exact value" })).toHaveValue("1.0");
  });
});

describe("LiveNumber: leaving the box", () => {
  it("leaves focus where the reader tabbed, accepting a valid draft", () => {
    const onCommit = vi.fn();
    render(
      <>
        <Harness range={LINEAR} start="1.0" onCommit={onCommit} />
        <button type="button">next</button>
      </>,
    );
    fireEvent.keyDown(screen.getByRole("slider", { name: "Mass" }), { key: "Enter" });
    const box = screen.getByRole("textbox", { name: "Mass (kg), exact value" });
    fireEvent.change(box, { target: { value: "2.5" } });
    const next = screen.getByRole("button", { name: "next" });
    next.focus();
    fireEvent.blur(box);
    expect(onCommit).toHaveBeenCalledWith("2.5");
    expect(screen.getByRole("slider", { name: "Mass" })).not.toHaveFocus();
  });

  it("Escape discards the draft even if a blur follows", () => {
    const onCommit = vi.fn();
    render(<Harness range={LINEAR} start="1.0" onCommit={onCommit} />);
    fireEvent.keyDown(screen.getByRole("slider", { name: "Mass" }), { key: "Enter" });
    const box = screen.getByRole("textbox", { name: "Mass (kg), exact value" });
    fireEvent.change(box, { target: { value: "7" } });
    fireEvent.keyDown(box, { key: "Escape" });
    fireEvent.blur(box);
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByRole("slider", { name: "Mass" })).toHaveAttribute("aria-valuenow", "1");
  });
});

describe("stepValue: a range through zero, and a value that is not a number", () => {
  const SYM: LiveRange = { scale: "linear", min: -0.5, max: 0.5, step: 0.01 };
  it("steps across zero without float noise", () => {
    // -0.01 + 0.01 = 0 and 0 + 0.01 = 0.01 exactly, after rounding to the step's 2 decimals.
    expect(stepValue(SYM, -0.01, 1)).toBe(0);
    expect(stepValue(SYM, 0, 1)).toBe(0.01);
    expect(stepValue(SYM, -0.49, -5)).toBe(-0.5);
  });
  it("starts from the minimum when the current text is not a number", () => {
    expect(stepValue(SYM, Number.NaN, 1)).toBe(-0.49);
  });
});
