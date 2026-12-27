import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KitLab } from "./KitLab";

// Plotly needs a real browser; the end-to-end tests draw the charts.
vi.mock("./PlotlyChart", () => ({ PlotlyChart: () => null }));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response("{}", { status: 404 }))),
  );
});

const box = (name: string) => document.querySelector<HTMLInputElement>(`#field-${name}`)!;

describe("typing a number key by key", () => {
  it("leaves the protons alone when the nucleons pass through 2 and 23", async () => {
    render(<KitLab id="physics.foundations.gold_foil" />);
    const user = userEvent.setup();
    await user.clear(box("nucleons"));
    await user.type(box("nucleons"), "238");
    expect(box("nucleons")).toHaveValue("238");
    expect(box("protons")).toHaveValue("79");
  });

  it("still lowers the protons when the nucleons end below them", async () => {
    render(<KitLab id="physics.foundations.gold_foil" />);
    const user = userEvent.setup();
    await user.clear(box("nucleons"));
    await user.type(box("nucleons"), "50");
    expect(box("protons")).toHaveValue("20"); // 0.4 of 50: a light nucleus
    // Another setting is a new change, which starts from what is on the page.
    await user.clear(box("energy"));
    await user.type(box("energy"), "7");
    expect(box("protons")).toHaveValue("20");
  });

  it("keeps the fluid's density when a thickness passes through another fluid's", async () => {
    render(<KitLab id="physics.foundations.fluid" />);
    const density = box("fluid_density").value;
    const user = userEvent.setup();
    await user.clear(box("viscosity"));
    await user.type(box("viscosity"), "1.45"); // through 1.4, which is glycerol
    expect(box("fluid_density").value).toBe(density);
    expect(screen.getByLabelText(/^Density of the fluid/)).toBeInTheDocument();
  });
});
