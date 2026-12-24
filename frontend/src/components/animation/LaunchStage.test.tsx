import { render, screen } from "@testing-library/react";

import { LaunchStage } from "./LaunchStage";

const LAUNCH = { speed: 10, angle: 53, height: 0, gravity: 9.8 };
// Rises to 3.2 m at x = 5 m, lands at x = 10 m.
const FLIGHT = { t: [0, 0.8, 1.6], x: [0, 5, 10], y: [0, 3.2, 0], maxHeight: 3.2, range: 10 };
const at = (sample: number, launch = LAUNCH) =>
  render(
    <LaunchStage
      label="flight"
      title="flight"
      launch={launch}
      flight={{ ...FLIGHT, sample, landed: sample === 2 }}
      ghost={null}
      before={null}
    />,
  );

describe("LaunchStage", () => {
  it("writes the launch angle beside the barrel", () => {
    at(0);
    expect(screen.getByTestId("angle-label")).toHaveTextContent("53°");
  });

  it("marks the highest point with its value once the ball has reached it", () => {
    const { unmount } = at(0);
    expect(screen.queryByTestId("max-height")).not.toBeInTheDocument();
    unmount();
    at(1);
    expect(screen.getByTestId("max-height")).toHaveTextContent("Maximum height 3.2 m");
    expect(screen.queryByTestId("range-mark")).not.toBeInTheDocument();
  });

  it("states the range once the ball has landed", () => {
    at(2);
    expect(screen.getByTestId("range-mark")).toHaveTextContent("Range 10 m");
  });

  it("keeps a throw that the wind blew back on the picture, and says it landed behind", () => {
    // Out to x = 2 m, then back to 6 m behind the launcher.
    const back = { t: [0, 0.8, 1.6], x: [0, 2, -6], y: [0, 3.2, 0], maxHeight: 3.2, range: -6 };
    const { container } = render(
      <LaunchStage
        label="flight"
        title="flight"
        launch={{ ...LAUNCH, wind: -20 }}
        flight={{ ...back, sample: 2, landed: true }}
        ghost={null}
        before={null}
      />,
    );
    expect(screen.getByTestId("range-mark")).toHaveTextContent("Landed 6 m behind");
    expect(screen.getByTestId("wind")).toHaveTextContent("Headwind 20 m/s");
    const path = container.querySelector('[data-testid="path"]')!.getAttribute("points")!;
    const xs = path.split(" ").map((p) => Number(p.split(",")[0]));
    expect(xs[2]).toBeLessThan(xs[0]!);
    expect(xs[2]).toBeGreaterThan(0);
  });

  it("names a wind from behind, and shows none in still air", () => {
    const { unmount } = at(0, { ...LAUNCH, wind: 5 } as typeof LAUNCH);
    expect(screen.getByTestId("wind")).toHaveTextContent("Wind 5 m/s");
    unmount();
    at(0);
    expect(screen.queryByTestId("wind")).toBeNull();
  });

  it("draws x and y at one scale", () => {
    const { container } = at(2);
    const path = container.querySelector('[data-testid="path"]')!.getAttribute("points")!;
    const [a, b] = path.split(" ").map((p) => p.split(",").map(Number)) as [number[], number[]];
    // From (0, 0) to (5, 3.2) in metres; pixels are rounded to a hundredth.
    expect((b[0]! - a[0]!) / (a[1]! - b[1]!)).toBeCloseTo(5 / 3.2, 2);
  });
});
