import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, labelExperiment, type ModelResponse } from "@/lib/api/client";
import { RunName, SaveRun } from "./RunName";

vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  labelExperiment: vi.fn(),
}));
const label = vi.mocked(labelExperiment);
type Labelled = Awaited<ReturnType<typeof labelExperiment>>;

const run = (id: string, saved = true) =>
  ({ metadata: { run_id: id, experiment_saved: saved } }) as ModelResponse;
const box = () => screen.getByLabelText("Name this run");

describe("RunName", () => {
  beforeEach(() => {
    label.mockReset();
    label.mockImplementation(async (_, { name }) => ({ name }) as Labelled);
  });

  it("puts a name typed before the run on that run, once", async () => {
    const { rerender } = render(<RunName run={null} />);
    await userEvent.type(box(), "  Moon gravity ");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(<RunName run={run("a")} />);
    expect(await screen.findByText("Saved in Experiments as “Moon gravity”.")).toBeVisible();
    expect(box()).toHaveValue("");
    rerender(<RunName run={run("b")} />);
    expect(label.mock.calls).toEqual([["a", { name: "Moon gravity" }]]);
    expect(screen.queryByText(/Saved in Experiments/)).not.toBeInTheDocument();
  });

  it("names the run on screen from the button or with Enter", async () => {
    render(<RunName run={run("a")} />);
    await userEvent.type(box(), "First");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    await userEvent.type(box(), "Second{Enter}");
    await waitFor(() => expect(label).toHaveBeenCalledTimes(2));
    expect(label.mock.calls).toEqual([
      ["a", { name: "First" }],
      ["a", { name: "Second" }],
    ]);
  });

  it("offers nothing to name when the run was not saved", async () => {
    const { rerender } = render(<RunName run={null} />);
    await userEvent.type(box(), "Lost");
    rerender(<RunName run={run("a", false)} />);
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(label).not.toHaveBeenCalled();
    expect(box()).toHaveValue("Lost");
  });

  it("keeps the name and says why when it could not be saved", async () => {
    label.mockRejectedValue(new ApiError(422, "Name is too long."));
    render(<RunName run={run("a")} />);
    await userEvent.type(box(), "Long{Enter}");
    expect(await screen.findByText("Name is too long.")).toBeVisible();
    expect(box()).toHaveValue("Long");
  });

  it("asks for a name on a Quant page only once the run is to be saved", async () => {
    const { rerender } = render(<SaveRun save={false} onChange={() => {}} run={null} />);
    expect(screen.queryByLabelText("Name this run")).not.toBeInTheDocument();
    rerender(<SaveRun save onChange={() => {}} run={null} />);
    expect(box()).toBeVisible();
  });

  it("saves a name when the box is left, once", async () => {
    render(
      <>
        <RunName run={run("a")} />
        <a href="#elsewhere">Experiments</a>
      </>,
    );
    await userEvent.type(box(), "Left behind");
    await userEvent.click(screen.getByRole("link"));
    expect(await screen.findByText("Saved in Experiments as “Left behind”.")).toBeVisible();
    await userEvent.click(box());
    await userEvent.click(screen.getByRole("link"));
    expect(label.mock.calls).toEqual([["a", { name: "Left behind" }]]);
  });

  it("keeps a half-typed name while another window is in front", async () => {
    render(<RunName run={run("a")} />);
    await userEvent.type(box(), "Pendulum 50");
    fireEvent.blur(box()); // the window lost focus: the box is still the document's active element
    expect(label).not.toHaveBeenCalled();
    expect(box()).toHaveValue("Pendulum 50");
  });
});
