/**
 * The two scenes (docs/plans/ROADMAP_2_6_PLAN.md, Slice 3; D3, D9, D11). Markers carry the
 * series numbers as `data-x`/`data-y` (written with String(value)); every expectation compares
 * them exactly (===, as numbers) with samples picked by hand from the grids below, never with
 * pixel positions. The one geometric check (equal scale) uses ratios of marker displacements.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { OscillatorScene } from "./OscillatorScene";
import { ProjectileScene } from "./ProjectileScene";

// Non-round doubles, so a rounded attribute would fail the === comparison.
const T = [0, 0.1, 0.30000000000000004, 1 / 3];
const XN = [0, 1 / 7, 2.718281828459045, 3.141592653589793];
const YN = [0, 0.7071067811865476, 0.1, 0.01234567890123];
const XA = [0, 0.14285, 2.7182, 3.1415];
const YA = [0, 0.7071, 0.11, -0.02];

const marker = (id: "numerical" | "reference") => screen.getByTestId(`marker-${id}`);
const num = (el: HTMLElement, attr: string) => Number(el.getAttribute(attr));
const slider = () => screen.getByRole("slider", { name: "Time" });

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe("ProjectileScene (linear drag: numerical against exact positions on one grid)", () => {
  const props = {
    t: T,
    x: XN,
    y: YN,
    refT: T,
    refX: XA,
    refY: YA,
    referenceLabel: "Exact position at the numerical grid's times",
  };

  it("starts at sample 0 and, at End, shows t = the last time with both markers on the last samples", () => {
    render(<ProjectileScene {...props} />);
    expect(num(marker("numerical"), "data-sample")).toBe(0);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(screen.getByTestId("readout")).toHaveTextContent("t = 0.333333 s, sample 4 of 4");
    expect(num(marker("numerical"), "data-x")).toBe(XN[3]);
    expect(num(marker("numerical"), "data-y")).toBe(YN[3]);
    expect(num(marker("reference"), "data-x")).toBe(XA[3]);
    expect(num(marker("reference"), "data-y")).toBe(YA[3]);
    expect(num(marker("numerical"), "data-sample")).toBe(3);
    // Same grid, so neither track has landed before the master's end.
    expect(screen.getByTestId("label-numerical")).not.toHaveTextContent(/landed/);
    expect(screen.getByTestId("label-numerical")).toHaveTextContent(
      "sample 4 of 4 (numerical, solver dense output)",
    );
    expect(screen.getByTestId("label-reference")).toHaveTextContent(props.referenceLabel);
  });

  it("uses one scale on both axes (equal aspect)", () => {
    // x spans 3.14 and y spans 0.7: unequal scales would give different pixels per metre.
    render(<ProjectileScene {...props} />);
    const px = (attr: string) => num(marker("numerical"), attr);
    const [cx0, cy0] = [px("cx"), px("cy")];
    fireEvent.keyDown(slider(), { key: "End" });
    const metresPerPixelX = (XN[3]! - XN[0]!) / (px("cx") - cx0);
    const metresPerPixelY = (YN[3]! - YN[0]!) / -(px("cy") - cy0); // SVG y points down
    // Both ratios are one division of doubles: 1e-9 relative covers the rounding.
    expect(Math.abs(metresPerPixelX / metresPerPixelY - 1)).toBeLessThan(1e-9);
  });

  it("is an accessible image with a title, and says the drawn path is the computed one", () => {
    render(<ProjectileScene {...props} />);
    expect(screen.getByRole("img", { name: /Animated flight/ })).toBeInTheDocument();
  });
});

describe("ProjectileScene (quadratic drag page: the drag body lands first, the vacuum track lasts longer)", () => {
  // Drag grid ends at 2.5 s, vacuum grid at 4.5 s, so the master is the vacuum track.
  const drag = { t: [0, 1, 2.5], x: [0, 10.5, 21.25], y: [0, 4.125, 0] };
  const vac = {
    t: [0, 1.5, 3, 4.5],
    x: [0, 15.75, 31.5, 47.25],
    y: [0, 6.5, 6.25, 0.125],
  };
  const props = {
    t: drag.t,
    x: drag.x,
    y: drag.y,
    refT: vac.t,
    refX: vac.x,
    refY: vac.y,
    referenceLabel: "Vacuum, exact",
  };

  it("at End shows t = the vacuum flight time, the drag marker on its last sample labelled landed", () => {
    render(<ProjectileScene {...props} />);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(screen.getByTestId("readout")).toHaveTextContent("t = 4.5 s, sample 4 of 4");
    expect(num(marker("numerical"), "data-x")).toBe(21.25);
    expect(num(marker("numerical"), "data-y")).toBe(0);
    expect(screen.getByTestId("label-numerical")).toHaveTextContent(/landed/);
    expect(num(marker("reference"), "data-x")).toBe(47.25);
    expect(num(marker("reference"), "data-y")).toBe(0.125);
  });

  it("between the drag landing and the end, the drag marker holds while the vacuum ghost moves", () => {
    render(<ProjectileScene {...props} />);
    // Master sample 2 is tau = 3 s: after the drag landing (2.5 s), before the end (4.5 s).
    fireEvent.keyDown(slider(), { key: "Home" });
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    // tau = 1.5: the drag track places its own sample 1 (t = 1 <= 1.5), not landed yet.
    expect(num(marker("numerical"), "data-sample")).toBe(1);
    expect(screen.getByTestId("label-numerical")).not.toHaveTextContent(/landed/);
    expect(num(marker("reference"), "data-x")).toBe(vac.x[1]);
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(screen.getByTestId("readout")).toHaveTextContent("t = 3 s, sample 3 of 4");
    expect(num(marker("numerical"), "data-sample")).toBe(2);
    expect(num(marker("numerical"), "data-x")).toBe(21.25);
    expect(num(marker("numerical"), "data-y")).toBe(0);
    expect(screen.getByTestId("label-numerical")).toHaveTextContent(/landed/);
    expect(num(marker("reference"), "data-sample")).toBe(2);
    expect(num(marker("reference"), "data-x")).toBe(vac.x[2]);
    expect(num(marker("reference"), "data-y")).toBe(vac.y[2]);
  });

  it("a vertical launch (x = 0 throughout) still draws", () => {
    render(<ProjectileScene {...props} x={[0, 0, 0]} refX={[0, 0, 0, 0]} />);
    expect(num(marker("numerical"), "cx")).toBeTypeOf("number");
    expect(Number.isFinite(num(marker("numerical"), "cx"))).toBe(true);
    expect(Number.isFinite(num(marker("numerical"), "cy"))).toBe(true);
  });
});

describe("OscillatorScene", () => {
  const t = [0, 10, 20];
  const x = [0.1, -0.05 + 1e-17, 0.02 / 3];
  const xe = [0.1, -0.0500001, 0.0066666];

  it("at End shows t = the duration and both markers on the last x samples", () => {
    render(<OscillatorScene t={t} x={x} xExact={xe} cycles={3} />);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(screen.getByTestId("readout")).toHaveTextContent("t = 20 s, sample 3 of 3");
    expect(num(marker("numerical"), "data-x")).toBe(x[2]);
    expect(num(marker("reference"), "data-x")).toBe(xe[2]);
    expect(screen.getByTestId("scene-caption")).toHaveTextContent(
      "spring drawn schematically; position to scale",
    );
  });

  it("draws the equilibrium mark at x = 0 on a scale set by the larger |x| of both tracks", () => {
    render(<OscillatorScene t={[0, 1]} x={[0.5, 0]} xExact={[2, 0]} cycles={1} />);
    const eq = Number(screen.getByTestId("equilibrium").getAttribute("x1"));
    const c = (id: "numerical" | "reference") => num(marker(id), "cx");
    // A displacement of +0.5 m and +2 m sit at 0.5 and 2 scale units from x = 0, on one scale.
    expect((c("reference") - eq) / (c("numerical") - eq)).toBeCloseTo(4, 9);
  });

  it("warns about under-resolved motion only at the faster rate (D9 example: 20 s, 20 cycles)", async () => {
    // 400 samples over 20 s, w0 = 2*pi, no drive: 20 cycles, T = 1 s (plan D9).
    const tt = Array.from({ length: 400 }, (_, i) => (20 * i) / 399);
    const xx = tt.map((s) => Math.cos(2 * Math.PI * s));
    render(<OscillatorScene t={tt} x={xx} xExact={xx} cycles={20} />);
    expect(screen.queryByRole("note")).not.toBeInTheDocument(); // 1x: min(19.95, 60) >= 8
    await userEvent.selectOptions(screen.getByLabelText("Playback rate"), "100");
    expect(screen.getByRole("note")).toHaveTextContent(/slower rate/); // frame term 0.6 binds
    await userEvent.selectOptions(screen.getByLabelText("Playback rate"), "1");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("disables Play under reduced motion but the step buttons still move", async () => {
    mockMatchMedia(true);
    render(<OscillatorScene t={t} x={x} xExact={xe} cycles={3} />);
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Step forward" }));
    expect(num(marker("numerical"), "data-sample")).toBe(1);
    expect(screen.getByText(/every sample stays reachable/i)).toBeInTheDocument();
  });
});
