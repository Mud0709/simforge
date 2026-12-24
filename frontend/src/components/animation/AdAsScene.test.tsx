import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AdAsResponse } from "@/lib/api/client";
import { AdAsScene } from "./AdAsScene";

/**
 * A permanent 4% rise in demand with η = 1 and κ = 1, worked by hand: AD is p = 4 − x and SRAS is
 * p = s + x, so x = (4 − s)/2 and p = (4 + s)/2.
 */
const result = {
  metadata: { run_id: "a" },
  parameters: { eta: 1, kappa: 1 },
  periods: [0, 1, 2],
  ad_position: [0, 4, 4],
  sras_position: [0, 0, 2],
  output_gap: [0, 2, 1],
  price: [0, 2, 3],
} as unknown as AdAsResponse;

/** The two ends of a drawn line. */
const ends = (id: string) =>
  screen
    .getByTestId(id)
    .getAttribute("d")!
    .slice(1)
    .split("L")
    .map((p) => p.split(" ").map(Number));

describe("AdAsScene", () => {
  it("draws both curves through the economy in every period", () => {
    render(<AdAsScene result={result} />);
    for (let period = 0; period < 3; period++) {
      if (period) fireEvent.click(screen.getByRole("button", { name: "Step forward" }));
      const move = screen.getByTestId("economy").style.transform;
      const [x, y] = move.match(/-?[\d.]+/g)!.map(Number);
      for (const id of ["ad", "sras"]) {
        const [[x1, y1], [x2, y2]] = ends(id) as [[number, number], [number, number]];
        expect(y1 + ((y2 - y1) * (x! - x1)) / (x2 - x1)).toBeCloseTo(y!, 0);
      }
    }
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("Period 2: output is 1% above");
  });

  it("names a curve's start only once it has moved", () => {
    render(<AdAsScene result={result} />);
    expect(screen.queryByTestId("ad-start")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Step forward" }));
    expect(screen.getByTestId("ad-start")).toBeInTheDocument();
    expect(screen.queryByTestId("sras-start")).toBeNull();
  });
});
