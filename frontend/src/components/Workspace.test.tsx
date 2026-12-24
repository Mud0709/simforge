import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { useEffect, type ReactNode } from "react";
import { vi } from "vitest";

import { RunBar } from "./playback";
import { Workspace } from "./Workspace";

const PLACEHOLDERS = {
  visualisation: "Charts appear here.",
  results: "Numbers appear here.",
  assumptions: "Assumptions appear here.",
  validation: "Checks appear here.",
};
const region = (name: string) => within(screen.getByRole("region", { name }));

describe("Workspace", () => {
  it("never shows a second run button while the page is being put together", () => {
    const mounted = vi.fn();
    function Button() {
      useEffect(mounted, []);
      return <button>Run</button>;
    }
    render(
      <Workspace
        parameters={<p>form</p>}
        runButton={<Button />}
        scene={<RunBar>controls</RunBar>}
        visualisation={null}
        results={null}
        assumptions={null}
        validation={null}
        placeholders={PLACEHOLDERS}
      />,
    );
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it("always has exactly one run button, also when the picture has nothing to play", () => {
    const page = (scene: ReactNode) => (
      <Workspace
        parameters={<p>form</p>}
        runButton={<button>Run</button>}
        scene={scene}
        visualisation={null}
        results={null}
        assumptions={null}
        validation={null}
        placeholders={PLACEHOLDERS}
      />
    );
    const buttons = () => screen.getAllByRole("button", { name: "Run" });
    const still = <p>a picture that stands still</p>;
    const { rerender } = render(page(still));
    expect(buttons()).toHaveLength(1);
    rerender(page(<RunBar key="1">controls</RunBar>));
    expect(buttons()).toHaveLength(1);
    rerender(page(<RunBar key="2">controls</RunBar>)); // another run's picture replaces it
    expect(buttons()).toHaveLength(1);
    rerender(page(still));
    expect(buttons()).toHaveLength(1);
    rerender(page(null));
    expect(buttons()).toHaveLength(1);
  });

  it("shows each region's placeholder until it has content", () => {
    render(
      <Workspace
        parameters={<p>form</p>}
        runButton={<button>Run</button>}
        visualisation={null}
        results={<p>42</p>}
        assumptions={null}
        validation={null}
        placeholders={PLACEHOLDERS}
      />,
    );
    expect(region("Visualisation").getByText("Charts appear here.")).toBeInTheDocument();
    expect(region("Results").getByText("42")).toBeInTheDocument();
    expect(region("Results").queryByText("Numbers appear here.")).not.toBeInTheDocument();
  });

  it("marks every input-dependent region when the results are out of date", () => {
    render(
      <Workspace
        parameters={<p>form</p>}
        runButton={<button>Run</button>}
        visualisation={<p>chart</p>}
        results={<p>42</p>}
        assumptions={<p>assumed</p>}
        validation={<p>checked</p>}
        placeholders={PLACEHOLDERS}
        staleNote="Inputs changed."
      />,
    );
    for (const name of ["Visualisation", "Results", "Validation"]) {
      expect(region(name).getByText("Inputs changed.")).toBeInTheDocument();
    }
    // Nothing to mark while a region still shows its placeholder.
  });

  it("does not mark placeholders as out of date", () => {
    render(
      <Workspace
        parameters={<p>form</p>}
        runButton={<button>Run</button>}
        visualisation={null}
        results={null}
        assumptions={null}
        validation={null}
        placeholders={PLACEHOLDERS}
        staleNote="Inputs changed."
      />,
    );
    expect(screen.queryByText("Inputs changed.")).not.toBeInTheDocument();
  });

  it("announces only a short status line, not the whole results area", () => {
    const { container } = render(
      <Workspace
        parameters={<p>form</p>}
        runButton={<button>Run</button>}
        visualisation={<p>chart</p>}
        results={<p>42</p>}
        assumptions={null}
        validation={null}
        placeholders={PLACEHOLDERS}
        status="Run complete."
      />,
    );
    const live = container.querySelectorAll("[aria-live]");
    // The other one is the line that says a run's name was saved, empty until then.
    expect([...live].map((e) => e.textContent)).toEqual(["Run complete.", ""]);
  });

  const page = (scene?: ReactNode) => (
    <Workspace
      parameters={<form id="lab-form">form</form>}
      runButton={<button form="lab-form">Launch</button>}
      scene={scene}
      tryThis={["First question?", "Second question?"]}
      visualisation={<p>chart</p>}
      results={<p>42</p>}
      assumptions={null}
      validation={null}
      placeholders={PLACEHOLDERS}
    />
  );

  it("puts the run button under the graph when the model has no picture", () => {
    render(page());
    expect(screen.getByRole("button", { name: "Launch" })).toBeInTheDocument();
  });

  it("keeps the full results one click away and remembers the choice", async () => {
    localStorage.clear();
    const { container, unmount } = render(page(<p>picture</p>));
    const details = () => container.querySelector<HTMLDetailsElement>(".ws-details")!;
    expect(details().open).toBe(false);
    await userEvent.click(screen.getByText("Full results, checks and assumptions"));
    expect(localStorage.getItem("simforge.workspace.details")).toBe("open");
    unmount();
    const again = render(page(<p>picture</p>));
    expect(again.container.querySelector<HTMLDetailsElement>(".ws-details")!.open).toBe(true);
    localStorage.clear();
  });

  it("asks one question at a time", async () => {
    render(page());
    expect(screen.getByText("First question?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Another question" }));
    expect(screen.getByText("Second question?")).toBeInTheDocument();
    expect(screen.queryByText("First question?")).not.toBeInTheDocument();
  });
});
