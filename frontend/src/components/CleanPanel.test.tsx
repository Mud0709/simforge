import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { vi } from "vitest";

import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { CleanPanel } from "./CleanPanel";
import PROFILE from "./fixtures/messySurveyProfile.json";

vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

const DATASET: ChosenDataset = {
  label: "sample: messy survey",
  sha256: "f".repeat(64),
  source: { kind: "sample", sample_id: "messy_survey" },
  options: { delimiter: "comma", missing_markers: ["NA"], column_types: [] },
  columns: ["respondent_id", "age"],
};

function Chosen() {
  const { setDataset } = useQuantData();
  useEffect(() => setDataset(DATASET), [setDataset]);
  return null;
}

/** A cleaned response: the fixture profile plus the 5.1 fields (values chosen by hand). */
const CLEANED = {
  ...PROFILE,
  model: { ...PROFILE.model, id: "quant.data.clean" },
  recipe_sha256: "ab".repeat(32),
  recipe_log: [
    {
      step: 1,
      op: "drop_duplicates",
      rows_before: 10,
      rows_after: 9,
      cells_changed: 0,
      note: "Dropped 1 row(s).",
    },
  ],
  n_rows_in: 10,
  preview_source_rows: [1, 2],
};

afterEach(() => vi.unstubAllGlobals());

describe("CleanPanel", () => {
  it("asks for a profile first", async () => {
    render(
      <QuantDataProvider>
        <CleanPanel />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("clean-needs-profile")).toBeInTheDocument();
  });

  it("sends the dataset and the recipe, then shows the step log", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(CLEANED), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QuantDataProvider>
        <Chosen />
        <CleanPanel />
      </QuantDataProvider>,
    );
    expect(await screen.findByTestId("clean-dataset")).toHaveTextContent("messy survey");
    await user.selectOptions(screen.getByLabelText("New step"), "drop_duplicates");
    await user.click(screen.getByRole("button", { name: "Add step" }));
    await user.click(screen.getByRole("button", { name: "Apply recipe" }));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/quant\/data\/clean$/);
    expect(JSON.parse(String(init.body))).toEqual({
      source: { kind: "sample", sample_id: "messy_survey" },
      options: DATASET.options,
      recipe: { steps: [{ op: "drop_duplicates" }] },
      save_experiment: false,
    });
    expect(await screen.findByTestId("recipe-log")).toHaveTextContent("Dropped 1 row(s).");
    expect(screen.getByTestId("clean-rows")).toHaveTextContent("10 rows read");

    // Changing the recipe marks the result as out of date.
    await user.click(screen.getByRole("button", { name: "Remove step 1" }));
    expect(screen.getByRole("status")).toHaveTextContent("apply it again");
  });

  it("marks the result stale when another file of the same name is chosen", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(CLEANED), { status: 200 })),
    );
    function Other() {
      const { setDataset } = useQuantData();
      return (
        <button onClick={() => setDataset({ ...DATASET, sha256: "0".repeat(64) })}>other</button>
      );
    }
    const user = userEvent.setup();
    render(
      <QuantDataProvider>
        <Chosen />
        <Other />
        <CleanPanel />
      </QuantDataProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "Apply recipe" }));
    expect(await screen.findByTestId("clean-result")).not.toHaveClass("stale");
    await user.click(screen.getByRole("button", { name: "other" }));
    expect(screen.getByTestId("clean-result")).toHaveClass("stale");
  });
});
