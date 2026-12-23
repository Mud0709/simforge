import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { OrbitIntegratorResponse } from "@/lib/api/client";
import { OrbitRaceScene } from "./OrbitRaceScene";

const run = (
  method: string,
  steps: number,
  x: number[],
  y: number[],
  stop: string | null = null,
) => ({
  method,
  steps_per_orbit: steps,
  stop_reason: stop,
  n_completed: 6,
  planet: { x, y },
});

/** Orbit of size 1: true planet at (1, 0), (−1, 0), (1, 0). Distances below are by hand. */
const result = {
  metadata: { run_id: "a" },
  steps_per_orbit: [100, 8],
  orbit: { a: 1, apoapsis: 1 },
  frames: [0, 0.5, 1],
  exact_planet: { x: [1, -1, 1], y: [0, 0, 0] },
  runs: [
    run("euler", 100, [1, -1, 1], [0, 0, 0.3]),
    run("euler", 8, [1, -1.5], [0, 0], "escape"),
    run("rk4", 8, [1, -1, 1], [0, 0, 0]),
  ],
} as unknown as OrbitIntegratorResponse;

const step = () => fireEvent.click(screen.getByRole("button", { name: "Step forward" }));

describe("OrbitRaceScene", () => {
  it("opens on the fewest steps and says how far each planet has strayed", () => {
    render(<OrbitRaceScene result={result} />);
    expect(screen.getByTestId("away-euler")).toHaveTextContent("Euler: less than 0.1% away");
    step();
    expect(screen.getByTestId("away-euler")).toHaveTextContent("Euler: 50% away");
    expect(screen.getByTestId("away-rk4")).toHaveTextContent("RK4: less than 0.1% away");
    expect(screen.getByTestId("readout")).toHaveTextContent("orbit 0.5");
  });

  it("says when a planet has gone instead of giving a distance", () => {
    render(<OrbitRaceScene result={result} />);
    step();
    step();
    expect(screen.getByTestId("away-euler")).toHaveTextContent("Euler: flew away in orbit 1");
  });

  it("shows the other step count when it is picked", () => {
    render(<OrbitRaceScene result={result} />);
    step();
    step();
    fireEvent.change(screen.getByLabelText("Steps per orbit in the picture"), {
      target: { value: "100" },
    });
    expect(screen.getByTestId("away-euler")).toHaveTextContent("Euler: 30% away");
    expect(screen.queryByTestId("away-rk4")).toBeNull();
  });
});
