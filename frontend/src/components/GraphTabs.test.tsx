import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Graph, GraphTabs } from "./GraphTabs";

const tab = (name: string) => screen.getByRole("tab", { name });

describe("GraphTabs", () => {
  it("shows the first graph, and only the open one is mounted", async () => {
    render(
      <GraphTabs>
        <Graph name="Path">path chart</Graph>
        {null}
        <Graph name="Energy">energy chart</Graph>
      </GraphTabs>,
    );
    expect(screen.getByRole("tabpanel", { name: "Path" })).toHaveTextContent("path chart");
    expect(screen.queryByText("energy chart")).not.toBeInTheDocument();
    await userEvent.click(tab("Energy"));
    expect(tab("Energy")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Energy" })).toHaveTextContent("energy chart");
    expect(screen.queryByText("path chart")).not.toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys, round the ends", async () => {
    render(
      <GraphTabs>
        <Graph name="A">a</Graph>
        <Graph name="B">b</Graph>
      </GraphTabs>,
    );
    tab("A").focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(tab("B")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(tab("A")).toHaveFocus();
  });

  it("needs no tabs for one graph, and falls back when the open graph goes away", async () => {
    const { rerender } = render(
      <GraphTabs>
        <Graph name="A">a</Graph>
        <Graph name="B">b</Graph>
      </GraphTabs>,
    );
    await userEvent.click(tab("B"));
    rerender(
      <GraphTabs>
        <Graph name="A">a</Graph>
      </GraphTabs>,
    );
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByText("a")).toBeInTheDocument();
  });
});
