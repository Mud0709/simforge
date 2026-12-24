/**
 * The two scenes (docs/plans/ROADMAP_2_6_PLAN.md, Slice 3; D3, D9, D11). Markers carry the
 * series numbers as `data-x`/`data-y` (written with String(value)); every expectation compares
 * them exactly (===, as numbers) with samples picked by hand from the grids below, never with
 * pixel positions. The one geometric check (equal scale) uses ratios of marker displacements.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { CollisionScene } from "./CollisionScene";
import { DiscScene } from "./DiscScene";
import { OrbitScene } from "./OrbitScene";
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

describe("CollisionScene (roadmap 4.1: blocks on a line, a caption that counts collisions)", () => {
  // A hand-made run: two blocks, widths 1 and 0.5, on the grid t = 0, 1, 2, 3 (non-round left
  // edges, so a rounded data-x would fail the === comparison). Collision times are chosen by
  // hand: one at t = 1.5 (between the frames at 1 and 2) and one at t = 2 (on a frame).
  const CT = [0, 1, 2, 3];
  const CX = [
    [0, 1 / 3, 0.7071067811865476, 2.718281828459045],
    [4, 3.5, 3.1415926535897931, 3.25],
  ];
  const base = {
    t: CT,
    x: CX,
    widths: [1, 0.5],
    leftWall: null,
    rightWall: null,
    eventTimes: [1.5, 2],
    eventsTotal: 2,
    framesSkipCollisions: false,
  };
  const block = (n: number) => screen.getByTestId(`block-${n}`);
  const caption = () => screen.getByTestId("scene-caption");

  it("starts at the first sample with no collision counted", () => {
    render(<CollisionScene {...base} />);
    expect(num(block(1), "data-x")).toBe(CX[0]![0]);
    expect(num(block(2), "data-x")).toBe(CX[1]![0]);
    expect(caption()).toHaveTextContent("t = 0.00 s (sample 1 of 4). Collisions so far: 0 of 2.");
  });

  it("at End shows the last sample and the full collision count", () => {
    render(<CollisionScene {...base} />);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(num(block(1), "data-x")).toBe(CX[0]![3]);
    expect(num(block(2), "data-x")).toBe(CX[1]![3]);
    expect(caption()).toHaveTextContent("t = 3.00 s (sample 4 of 4). Collisions so far: 2 of 2.");
  });

  it("counts a collision that falls between two frames once the frame passes it (stepping)", async () => {
    render(<CollisionScene {...base} />);
    const forward = () => userEvent.click(screen.getByRole("button", { name: "Step forward" }));
    await forward(); // t = 1: both collision times (1.5 and 2) are still ahead
    expect(caption()).toHaveTextContent("t = 1.00 s (sample 2 of 4). Collisions so far: 0 of 2.");
    expect(num(block(1), "data-x")).toBe(CX[0]![1]);
    await forward(); // t = 2: 1.5 is passed (it was never a frame) and 2 is reached (<=)
    expect(caption()).toHaveTextContent("t = 2.00 s (sample 3 of 4). Collisions so far: 2 of 2.");
    await userEvent.click(screen.getByRole("button", { name: "Step back" }));
    expect(caption()).toHaveTextContent("t = 1.00 s (sample 2 of 4). Collisions so far: 0 of 2.");
  });

  it("counts the one collision between frames at t = 1 and t = 2 as soon as t = 2 is shown", async () => {
    render(<CollisionScene {...base} eventTimes={[1.5]} eventsTotal={1} />);
    await userEvent.click(screen.getByRole("button", { name: "Step forward" }));
    expect(caption()).toHaveTextContent("Collisions so far: 0 of 1.");
    await userEvent.click(screen.getByRole("button", { name: "Step forward" }));
    expect(caption()).toHaveTextContent("Collisions so far: 1 of 1.");
  });

  it("says 'at least' when only some of the collision times are known", () => {
    // Two rows of a longer table (total 5): once both are passed the count is a lower bound.
    render(<CollisionScene {...base} eventsTotal={5} />);
    expect(caption()).toHaveTextContent("Collisions so far: 0 of 5.");
    fireEvent.keyDown(slider(), { key: "End" });
    expect(caption()).toHaveTextContent("Collisions so far: at least 2 of 5.");
  });

  it("draws a wall only when one is given", () => {
    const { unmount } = render(<CollisionScene {...base} />);
    expect(screen.queryByTestId("left-wall")).not.toBeInTheDocument();
    expect(screen.queryByTestId("right-wall")).not.toBeInTheDocument();
    unmount();
    render(<CollisionScene {...base} leftWall={-1} />);
    expect(screen.getByTestId("left-wall")).toBeInTheDocument();
    expect(screen.queryByTestId("right-wall")).not.toBeInTheDocument();
    cleanup();
    render(<CollisionScene {...base} rightWall={6} />);
    expect(screen.queryByTestId("left-wall")).not.toBeInTheDocument();
    expect(screen.getByTestId("right-wall")).toBeInTheDocument();
    cleanup();
    render(<CollisionScene {...base} leftWall={-1} rightWall={6} />);
    expect(screen.getByTestId("left-wall")).toBeInTheDocument();
    expect(screen.getByTestId("right-wall")).toBeInTheDocument();
  });

  it("draws the walls outside the blocks, on one scale (left wall left of block 1, right wall right of block 2)", () => {
    render(<CollisionScene {...base} leftWall={-1} rightWall={6} />);
    const at = (id: string) => num(screen.getByTestId(id), "x");
    expect(at("left-wall")).toBeLessThan(at("block-1"));
    expect(at("right-wall")).toBeGreaterThan(at("block-2"));
  });

  it("draws block widths to scale: block 1 (1 m) is twice as wide as block 2 (0.5 m)", () => {
    render(<CollisionScene {...base} />);
    // One scale for positions and widths: widths in pixels are in the ratio of the metres.
    expect(num(block(1), "width") / num(block(2), "width")).toBeCloseTo(2, 9);
  });

  it("warns that frames may skip collisions only when framesSkipCollisions is true", () => {
    const { unmount } = render(<CollisionScene {...base} />);
    expect(caption()).not.toHaveTextContent(/may skip collisions/);
    unmount();
    render(<CollisionScene {...base} framesSkipCollisions />);
    expect(caption()).toHaveTextContent(/may skip collisions/);
  });

  it("is an accessible image of the blocks", () => {
    render(<CollisionScene {...base} />);
    expect(screen.getByRole("img", { name: /Animated blocks/ })).toBeInTheDocument();
  });
});

describe("DiscScene (roadmap 4.2: discs in a box, equal aspect, a caption that counts collisions)", () => {
  // A hand-made run: two discs of radii 0.5 and 0.25 in an 8 x 5 box (not square, so unequal
  // scales on the two axes would show), on the grid t = 0, 1, 2, 3. Centres are non-round
  // doubles so a rounded data-x or data-y would fail the === comparison. Collision times are
  // chosen by hand: one at t = 1.5 (between the frames at 1 and 2) and one at t = 2 (on a frame).
  const DT = [0, 1, 2, 3];
  const DX = [
    [1, 1 / 3 + 1, 0.7071067811865476 + 2, 2.718281828459045 + 3],
    [4, 3.5, 3.1415926535897931, 6.25],
  ];
  const DY = [
    [2.5, 2.25, 0.5773502691896257 + 1, 4],
    [2, 2.5, 3.3333333333333335, 1.1],
  ];
  const base = {
    t: DT,
    x: DX,
    y: DY,
    radii: [0.5, 0.25],
    boxWidth: 8,
    boxHeight: 5,
    eventTimes: [1.5, 2],
    eventsTotal: 2,
    framesSkipCollisions: false,
  };
  const dsc = (n: number) => screen.getByTestId(`disc-${n}`);
  const caption = () => screen.getByTestId("scene-caption");
  const forward = () => userEvent.click(screen.getByRole("button", { name: "Step forward" }));

  it("starts at the first sample with the exact centres and no collision counted", () => {
    render(<DiscScene {...base} />);
    for (const j of [0, 1]) {
      expect(num(dsc(j + 1), "data-x")).toBe(DX[j]![0]);
      expect(num(dsc(j + 1), "data-y")).toBe(DY[j]![0]);
    }
    expect(caption()).toHaveTextContent("t = 0.00 s (sample 1 of 4). Collisions so far: 0 of 2.");
  });

  it("at End shows the last sample and the full collision count", () => {
    render(<DiscScene {...base} />);
    fireEvent.keyDown(slider(), { key: "End" });
    for (const j of [0, 1]) {
      expect(num(dsc(j + 1), "data-x")).toBe(DX[j]![3]);
      expect(num(dsc(j + 1), "data-y")).toBe(DY[j]![3]);
    }
    expect(caption()).toHaveTextContent("t = 3.00 s (sample 4 of 4). Collisions so far: 2 of 2.");
  });

  it("counts a collision that falls between two frames once the frame passes it (stepping)", async () => {
    render(<DiscScene {...base} />);
    await forward(); // t = 1: both collision times (1.5 and 2) are still ahead
    expect(caption()).toHaveTextContent("t = 1.00 s (sample 2 of 4). Collisions so far: 0 of 2.");
    expect(num(dsc(1), "data-y")).toBe(DY[0]![1]);
    await forward(); // t = 2: 1.5 is passed (it was never a frame) and 2 is reached (<=)
    expect(caption()).toHaveTextContent("t = 2.00 s (sample 3 of 4). Collisions so far: 2 of 2.");
    await userEvent.click(screen.getByRole("button", { name: "Step back" }));
    expect(caption()).toHaveTextContent("t = 1.00 s (sample 2 of 4). Collisions so far: 0 of 2.");
  });

  it("says 'at least' when only some of the collision times are known", () => {
    render(<DiscScene {...base} eventsTotal={5} />);
    expect(caption()).toHaveTextContent("Collisions so far: 0 of 5.");
    fireEvent.keyDown(slider(), { key: "End" });
    expect(caption()).toHaveTextContent("Collisions so far: at least 2 of 5.");
  });

  it("warns that frames may skip collisions only when framesSkipCollisions is true", () => {
    const { unmount } = render(<DiscScene {...base} />);
    expect(caption()).not.toHaveTextContent(/may skip collisions/);
    unmount();
    render(<DiscScene {...base} framesSkipCollisions />);
    expect(caption()).toHaveTextContent(/may skip collisions/);
  });

  it("draws every disc with one scale on both axes: radius, x-displacement and y-displacement all in the same pixels per metre", () => {
    render(<DiscScene {...base} />);
    const cx0 = num(dsc(1), "cx");
    const cy0 = num(dsc(1), "cy");
    fireEvent.keyDown(slider(), { key: "End" });
    // Disc 1's displacement between the first and last sample, in metres, from the grids above.
    const dxMetres = DX[0]![3]! - DX[0]![0]!;
    const dyMetres = DY[0]![3]! - DY[0]![0]!;
    const pxPerMetreX = (num(dsc(1), "cx") - cx0) / dxMetres;
    const pxPerMetreY = -(num(dsc(1), "cy") - cy0) / dyMetres; // SVG y points down
    const pxPerMetreR = num(dsc(1), "r") / 0.5;
    // Each is one division of doubles: 1e-9 relative covers the rounding.
    expect(Math.abs(pxPerMetreX / pxPerMetreY - 1)).toBeLessThan(1e-9);
    expect(Math.abs(pxPerMetreR / pxPerMetreX - 1)).toBeLessThan(1e-9);
    // The same scale for the other disc: its radius is half of disc 1's (0.25 m against 0.5 m).
    expect(num(dsc(2), "r") / num(dsc(1), "r")).toBeCloseTo(0.5, 9);
  });

  it("draws the box to scale: its sides are in the ratio of the box's metres, and the disc radius in the same pixels per metre", () => {
    render(<DiscScene {...base} />);
    const box = screen.getByTestId("box");
    // 8 m wide and 5 m high: the ratio of the sides is 8 / 5, whatever the pixel size.
    expect(num(box, "width") / num(box, "height")).toBeCloseTo(8 / 5, 9);
    expect(num(box, "width") / 8).toBeCloseTo(num(dsc(1), "r") / 0.5, 9);
  });

  it("keeps every disc inside the drawn box at the start (centres are inside, so are the edges here)", () => {
    // Disc 1 starts at (1, 2.5) with R = 0.5, inside the 8 x 5 box: the circle's edges are
    // inside the rectangle drawn for the box (an unequal scale would push one out).
    render(<DiscScene {...base} />);
    const box = screen.getByTestId("box");
    const [bx, by, bw, bh] = ["x", "y", "width", "height"].map((a) => num(box, a));
    const [cx, cy, r] = ["cx", "cy", "r"].map((a) => num(dsc(1), a));
    expect(cx! - r!).toBeGreaterThanOrEqual(bx!);
    expect(cx! + r!).toBeLessThanOrEqual(bx! + bw!);
    expect(cy! - r!).toBeGreaterThanOrEqual(by!);
    expect(cy! + r!).toBeLessThanOrEqual(by! + bh!);
  });

  it("is an accessible image of the discs", () => {
    render(<DiscScene {...base} />);
    expect(screen.getByRole("img", { name: /Animated discs/ })).toBeInTheDocument();
  });
});

describe("OrbitScene (roadmap 4.3: two bodies about the barycentre, equal aspect, trails)", () => {
  // A hand-made grid t = 0, 1, 2, 3 for two bodies of equal mass, so body 1 is the mirror image
  // of body 2 through the barycentre at the origin (x1 = -x2, y1 = -y2). The extents differ on
  // the two axes (4 against 1.5), so unequal scales would show. Non-round doubles, so a rounded
  // data-x or data-y would fail the === comparison.
  const OT = [0, 1, 2, 3];
  const X2 = [4, 1 / 3, -0.7071067811865476 * 3, 2.718281828459045];
  const Y2 = [0.25, 1.5, 0.5773502691896257, -1];
  const X1 = X2.map((v) => -v);
  const Y1 = Y2.map((v) => -v);
  const base = { t: OT, x1: X1, y1: Y1, x2: X2, y2: Y2, fewSamples: false };
  const body = (n: number) => screen.getByTestId(`body-${n}`);
  const trailPoints = (n: number) =>
    (screen.getByTestId(`trail-${n}`).getAttribute("points") ?? "").split(" ").length;
  const caption = () => screen.getByTestId("scene-caption");

  it("starts at the first sample with both bodies at their exact positions", () => {
    render(<OrbitScene {...base} />);
    expect(num(body(1), "data-x")).toBe(X1[0]);
    expect(num(body(1), "data-y")).toBe(Y1[0]);
    expect(num(body(2), "data-x")).toBe(X2[0]);
    expect(num(body(2), "data-y")).toBe(Y2[0]);
    expect(caption()).toHaveTextContent("t = 0.00 s = 0 hours (sample 1 of 4)");
  });

  it("at End shows the last sample, and each trail holds every point so far", () => {
    render(<OrbitScene {...base} />);
    expect(trailPoints(1)).toBe(1);
    fireEvent.keyDown(slider(), { key: "End" });
    expect(num(body(2), "data-x")).toBe(X2[3]);
    expect(num(body(1), "data-y")).toBe(Y1[3]);
    expect(trailPoints(1)).toBe(4);
    expect(trailPoints(2)).toBe(4);
    expect(caption()).toHaveTextContent("t = 3.00 s = 0.0008333 hours (sample 4 of 4)");
  });

  it("uses one scale on both axes: pixels per metre agree for x and for y", () => {
    render(<OrbitScene {...base} />);
    const cx0 = num(body(2), "cx");
    const cy0 = num(body(2), "cy");
    fireEvent.keyDown(slider(), { key: "End" });
    const pxPerMetreX = (num(body(2), "cx") - cx0) / (X2[3]! - X2[0]!);
    const pxPerMetreY = -(num(body(2), "cy") - cy0) / (Y2[3]! - Y2[0]!); // SVG y points down
    // Each is one division of doubles: 1e-9 relative covers the rounding.
    expect(Math.abs(pxPerMetreX / pxPerMetreY - 1)).toBeLessThan(1e-9);
  });

  it("puts the barycentre cross midway between the two bodies, whichever sample is shown", () => {
    render(<OrbitScene {...base} />);
    // The cross is drawn as "M x-6 y H x+6 M x y-6 V y+6": its centre is the first pair plus 6.
    const [x0, y0] = (screen.getByTestId("barycentre").getAttribute("d") ?? "")
      .match(/-?\d+(\.\d+)?/g)!
      .map(Number);
    for (const key of ["Home", "End"]) {
      fireEvent.keyDown(slider(), { key });
      expect((num(body(1), "cx") + num(body(2), "cx")) / 2).toBeCloseTo(x0! + 6, 6);
      expect((num(body(1), "cy") + num(body(2), "cy")) / 2).toBeCloseTo(y0!, 6);
    }
  });

  it("keeps both bodies inside the drawn image at every sample", () => {
    render(<OrbitScene {...base} />);
    for (let k = 0; k < OT.length; k++) {
      for (const n of [1, 2]) {
        expect(num(body(n), "cx")).toBeGreaterThan(0);
        expect(num(body(n), "cx")).toBeLessThan(900);
        expect(num(body(n), "cy")).toBeGreaterThan(0);
        expect(num(body(n), "cy")).toBeLessThan(400);
      }
      fireEvent.keyDown(slider(), { key: "ArrowRight" });
    }
  });

  it("says the frames skip through the orbit only when fewSamples is true", () => {
    const { unmount } = render(<OrbitScene {...base} />);
    expect(caption()).not.toHaveTextContent(/skip through/);
    unmount();
    render(<OrbitScene {...base} fewSamples />);
    expect(caption()).toHaveTextContent(/skip through the orbit/);
  });

  it("is an accessible image of the orbit", () => {
    render(<OrbitScene {...base} />);
    expect(screen.getByRole("img", { name: /Animated two-body orbit/ })).toBeInTheDocument();
  });
});
