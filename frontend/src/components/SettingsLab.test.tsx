import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { exportTables } from "@/lib/export/tables";
import { inputFields, summaryFields } from "@/lib/reference/compare";
import { explain } from "@/lib/workspace/explain";
import { changeSentence, readings } from "@/lib/workspace/readings";
import {
  CHARGED_FIELDS,
  FIGURE_EIGHT_FIELDS,
  COMPARISON_FIELDS,
  PENDULUM_FIELDS,
  PI_FIELDS,
} from "@/lib/physics/fields";
import { ChargedLab } from "./ChargedLab";
import { DragComparisonLab } from "./DragComparisonLab";
import { PendulumLab } from "./PendulumLab";
import { PiLab } from "./PiLab";
import { ThreeBodyLab } from "./ThreeBodyLab";
import { STALE_INPUTS_NOTE } from "./Workspace";
import { CHARGED, DRAG, EIGHT, PENDULUM, PI } from "./settingsLabs.fixture";

vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

const as = (r: object) => r as unknown as ModelResponse;
const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

function mockApi(sim: unknown, status = 200) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    void init;
    if (String(url).endsWith("/presets"))
      return json([{ id: "a_preset", note: "What it is.", request: { mass: 7, speed: 3 } }]);
    if (String(url).endsWith("/simulate")) return json(sim, status);
    return json({ detail: "unexpected" }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const sent = (m: ReturnType<typeof mockApi>) =>
  m.mock.calls
    .filter((c) => String(c[0]).endsWith("/simulate"))
    .map((c) => JSON.parse(String(c[1]?.body)) as Record<string, unknown>);
const press = () => userEvent.click(screen.getByRole("button", { name: "Run" }));
const step = () => fireEvent.click(screen.getByRole("button", { name: "Step forward" }));

afterEach(() => vi.unstubAllGlobals());

const PAGES: [string, ComponentType, object, Record<string, number>, string[]][] = [
  ["pendulum", PendulumLab, PENDULUM, { theta0_deg: 120, length: 1, g: 9.81, mass: 0.2 }, ["Angle against time", "Time for one swing against release angle", "Energy against time"]], // prettier-ignore
  ["charged particle", ChargedLab, CHARGED, { charge: 1, mass: 1.007276, speed: 1e6, field: 0.5 }, ["Radius against speed", "Time for one circle against speed"]], // prettier-ignore
  ["three stars", ThreeBodyLab, EIGHT, { star_mass: 1, size: 1, nudge: 0, mass_ratio: 1, loops: 5 }, ["Distance from a figure eight in each loop", "How far the figure eight has turned", "Distance between the closest two stars against time", "Energy against time"]], // prettier-ignore
  ["π collisions", PiLab, PI, { digits: 3, speed: 1 }, ["Collisions so far against time", "Both speeds after each collision, on one circle"]], // prettier-ignore
  ["drag comparison", DragComparisonLab, DRAG, { initial_speed: 30, launch_angle_deg: 45, launch_height: 0, drag_share: 1, gravity: 9.81 }, ["Range against launch angle", "Drag against speed", "Speed against time"]], // prettier-ignore
];

describe.each(PAGES)("the %s page", (_, Lab, response, defaults, graphs) => {
  it("sends the contract's defaults and shows the scene, the graphs, the table and the checks", async () => {
    const api = mockApi(response);
    render(<Lab />);
    await press();
    expect(await screen.findByTestId("scene")).toBeInTheDocument();
    expect(sent(api)).toEqual([defaults]);
    for (const title of graphs)
      expect(screen.getByRole("img", { name: title })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Results", hidden: true })).toBeInTheDocument();
    expect(screen.getByText("Energy kept")).toBeInTheDocument();
  });
});

describe("SettingsLab", () => {
  it("fills the form from a preset, and says when the settings no longer match the result", async () => {
    const api = mockApi(PENDULUM);
    render(<PendulumLab />);
    await press();
    await screen.findByTestId("scene");
    await userEvent.click(screen.getByRole("button", { name: /a preset/i }));
    expect(screen.getByLabelText(/^Mass of the bob/)).toHaveValue("7");
    // What the preset leaves out goes back to its default.
    expect(screen.getByLabelText(/^Release angle/)).toHaveValue("120");
    expect(screen.getAllByText(STALE_INPUTS_NOTE)[0]).toBeInTheDocument();
    expect(sent(api)).toHaveLength(1);
  });

  it("refuses a value outside the contract without calling the server", async () => {
    const api = mockApi(PENDULUM);
    render(<PendulumLab />);
    const angle = screen.getByLabelText(/^Release angle/);
    await userEvent.clear(angle);
    await userEvent.type(angle, "180");
    await press();
    expect(screen.getByText(/≤ 179/)).toBeInTheDocument();
    expect(sent(api)).toHaveLength(0);
  });

  it("refuses part of a digit", async () => {
    const api = mockApi(PI);
    render(<PiLab />);
    const digits = screen.getByLabelText(/^Digits/);
    await userEvent.clear(digits);
    await userEvent.type(digits, "2.5");
    await press();
    expect(screen.getByText(/whole number/)).toBeInTheDocument();
    expect(sent(api)).toHaveLength(0);
  });

  it("shows the server's own message when a run fails", async () => {
    mockApi({ detail: "The server is busy." }, 503);
    render(<PendulumLab />);
    await press();
    expect(await screen.findByRole("alert")).toHaveTextContent("The server is busy.");
  });
});

describe("the scenes follow the run's own numbers", () => {
  async function open(Lab: ComponentType, response: object) {
    mockApi(response);
    render(<Lab />);
    await press();
    return within(await screen.findByTestId("scene"));
  }

  it("pendulum: the bob at the exact angle, the dashed one at the formula's", async () => {
    await open(PendulumLab, PENDULUM);
    expect(screen.getByTestId("bob")).toHaveAttribute("data-angle", "90");
    step();
    expect(screen.getByTestId("bob")).toHaveAttribute("data-angle", "0");
    expect(screen.getByTestId("scene-caption")).toHaveTextContent("now at −25°");
  });

  it("charged particle: the particle and the real time", async () => {
    await open(ChargedLab, CHARGED);
    step();
    expect(screen.getByTestId("particle")).toHaveAttribute("data-x", "0.001");
    expect(screen.getByTestId("readout")).toHaveTextContent("1.57 μs");
  });

  it("three stars: each at its own place, and the time and distance in words", async () => {
    await open(ThreeBodyLab, EIGHT);
    step();
    expect(screen.getByTestId("star-1")).toHaveAttribute("data-x", "0");
    expect(screen.getByTestId("star-2")).toHaveAttribute("data-y", "0.3");
    expect(screen.getByTestId("star-3")).toHaveAttribute("data-x", "-0.5");
    expect(screen.getByTestId("scene-caption")).toHaveTextContent(
      "After 0.25 years, or 0.25 loops, the closest two stars are 0.58 au apart.",
    );
  });

  it("π collisions: the count so far beside the blocks", async () => {
    await open(PiLab, PI);
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    step();
    step();
    expect(screen.getByTestId("count")).toHaveTextContent("2");
    expect(screen.getByTestId("small")).toHaveAttribute("data-x", "0");
    expect(screen.getByTestId("readout")).toHaveTextContent("1.70 s");
  });

  it("drag comparison: each ball on its own path, with its range once it lands", async () => {
    const scene = await open(DragComparisonLab, DRAG);
    expect(scene.queryByText("20 m")).toBeNull();
    step();
    step();
    expect(screen.getByTestId("ball-linear")).toHaveAttribute("data-x", "20");
    expect(scene.getByText("25 m")).toBeInTheDocument();
  });
});

describe("the answers", () => {
  const say = (r: object, change: object = {}) => {
    const text = explain(null, as({ ...r, ...change }))!;
    expect(text).not.toMatch(/NaN|undefined|null|Infinity|^(Yes|No)\b/);
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(60);
    expect(text.match(/[.?](\s|$)/g)!.length).toBeLessThanOrEqual(3);
    return text;
  };

  it("pendulum: how much longer, and above the pivot why it is worse still", () => {
    // 1.1803 is 18% longer.
    expect(say(PENDULUM)).toContain("From 90° one swing takes 7.42 s, 18% longer than the 6.28 s");
    expect(say(PENDULUM)).not.toContain("above the pivot");
    expect(say(PENDULUM, { theta0_deg: 91 })).toContain("above the pivot it gets weaker");
    const tiny = { ...PENDULUM.pendulum, period: 6.2952, period_ratio: 1.0019 };
    expect(say(PENDULUM, { theta0_deg: 10, pendulum: tiny })).toMatch(
      /hardly notice.*0\.19% longer/,
    );
  });

  it("charged particle: the size and the time of this circle", () => {
    expect(say(CHARGED)).toContain("radius 1 mm in 6.28 μs");
  });

  it("three stars: kept, turned or lost, and why", () => {
    const eight = (change: object, motion: object) =>
      say(EIGHT, { ...change, motion: { ...EIGHT.motion, ...motion } });
    expect(say(EIGHT)).toMatch(/can chase each other round a figure eight.*for 1 loop, at 1\.01/);
    const kept = eight({ nudge: -1 }, { loops_on_the_eight: 15, turned: -70.9 });
    expect(kept).toMatch(/for all 15 loops.*star 1 started 1% too close in.*turned 71° clockwise/);
    expect(eight({ nudge: 0.1 }, { turned: 0.4 })).toContain("hardly turned");
    const lost = { kept_the_eight: false, loops_on_the_eight: 7, ending: "flew_apart" };
    expect(eight({ nudge: 5 }, lost)).toMatch(
      /for 7 loops, then left it.*one star is five sizes from the middle/,
    );
    const heavy = { kept_the_eight: false, loops_on_the_eight: 0, turned: null };
    for (const ending of ["completed", "flew_apart", "too_close", "unpredictable"])
      expect(eight({ mass_ratio: 2, nudge: 3 }, { ...heavy, ending })).toMatch(
        /did not finish one loop.*started 3% too far out and has 2 times the mass/,
      );
  });

  it("π: the count and the digits, and silence if they ever disagree", () => {
    expect(say(PI)).toMatch(/^These blocks collide 3 times, and π starts with 3\./);
    // Digits of π cut short, never rounded: 3.1415, not 3.1416.
    const five = { digits: 5, collisions: 31415, pi_digits: "31415" };
    expect(say(PI, five)).toContain("collide 31,415 times, and π starts 3.1415.");
    const four = { digits: 4, collisions: 3141, pi_digits: "3141" };
    expect(say(PI, four)).toContain("collide 3,141 times, and π starts 3.141.");
    expect(explain(null, as({ ...PI, collisions: 4 }))).toBeNull();
  });

  it("drag: which kind lands further and why, both ways round", () => {
    expect(say(DRAG)).toMatch(/lands 20 m away if drag grows with speed and 25 m.*fades faster/);
    const [none, linear, squared] = DRAG.flights;
    const swap = (range: number) => ({ flights: [none, linear, { ...squared, range }] });
    const fast = { flights: [none, linear, { ...squared, impact_speed: 30 }] };
    expect(say(DRAG, fast)).toContain("more here than the fast fall");
    expect(say(DRAG, swap(15))).toContain("Falling faster than it was thrown");
    expect(say(DRAG, swap(20.1))).toMatch(/hardly matters here.*With no air it would land 40 m/);
  });
});

describe("what a changed setting did", () => {
  it("names the setting and its effect on each page", () => {
    const longer = {
      ...PENDULUM,
      theta0_deg: 120,
      pendulum: { ...PENDULUM.pendulum, period: 8.6 },
    };
    expect(changeSentence(as(PENDULUM), as(longer), PENDULUM_FIELDS)).toBe(
      "You changed release angle from 90° to 120°. Time for one swing went up from 7.42 s to 8.6 s.",
    );
    const faster = { ...CHARGED, speed: 2000, motion: { ...CHARGED.motion, radius: 2e-3 } };
    expect(changeSentence(as(CHARGED), as(faster), CHARGED_FIELDS)).toBe(
      "You changed speed from 1000 m/s to 2000 m/s. Radius of the circle went up from 1 mm to 2 mm.",
    );
    const big = { ...EIGHT, size: 4, motion: { ...EIGHT.motion, period: 8.05 } };
    expect(changeSentence(as(EIGHT), as(big), FIGURE_EIGHT_FIELDS)).toBe(
      "You changed size of the eight from 1 au to 4 au. Time for one loop went up from 1.01 years to 8.05 years.",
    );
    const more = { ...PI, digits: 2, collisions: 31 };
    expect(changeSentence(as(PI), as(more), PI_FIELDS)).toMatch(
      /^You changed the number of digits from 1 to 2\. Number of collisions .*3.*31/,
    );
    const thinner = { ...DRAG, drag_share: 0.1 };
    expect(changeSentence(as(DRAG), as(thinner), COMPARISON_FIELDS)).toMatch(
      /^You changed drag at launch from 1 to 0\.1\. Gap between the two landing places/,
    );
  });
});

describe("the log and the files", () => {
  it.each([
    ["pendulum", PENDULUM, 4, 9, ["swing", "period"]],
    ["charged", CHARGED, 4, 8, ["path", "speeds"]],
    ["pi", PI, 2, 6, ["blocks"]],
    ["eight", EIGHT, 5, 9, ["stars", "loops", "perfect_eight"]],
    ["drag", DRAG, 5, 15, ["path_none", "path_linear", "path_quadratic", "range_by_angle", "drag"]],
  ])("%s: every input and headline value is compared and exported", (_, r, inputs, sums, files) => {
    // The counts are the fields of each request and of each stored summary in the backend.
    expect(Object.keys(inputFields(as(r))!)).toHaveLength(inputs);
    expect(Object.keys(summaryFields(as(r))!)).toHaveLength(sums);
    expect(exportTables(r as never).map((t) => t.name)).toEqual(files);
    for (const t of exportTables(r as never))
      expect(new Set(t.columns.map((c) => c.values.length)).size).toBe(1);
    expect(readings(as(r))!.items).toHaveLength(4);
  });
});
