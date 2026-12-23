import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

import type { RecipeStep } from "@/lib/api/client";
import { OPS, RecipeEditor, newStep, parseRecipeJson } from "./RecipeEditor";

function Harness({ initial = [] as RecipeStep[], onSteps = (_: RecipeStep[]) => {} }) {
  const [steps, setSteps] = useState<RecipeStep[]>(initial);
  return (
    <RecipeEditor
      steps={steps}
      columns={["city", "temp_c"]}
      onChange={(s) => {
        setSteps(s);
        onSteps(s);
      }}
    />
  );
}

describe("RecipeEditor", () => {
  it("offers every 5.1 operation, each with a default step", () => {
    expect(OPS.map((o) => o.op)).toEqual([
      "select_columns",
      "drop_columns",
      "rename_column",
      "set_type",
      "drop_missing",
      "fill_missing",
      "forward_fill",
      "filter_range",
      "filter_categories",
      "drop_duplicates",
      "sort",
    ]);
    expect(newStep("sort")).toEqual({ op: "sort", column: "", descending: false });
    expect(newStep("filter_range")).toEqual({
      op: "filter_range",
      column: "",
      min: null,
      max: null,
    });
    expect(newStep("drop_missing")).toEqual({
      op: "drop_missing",
      columns: [],
      include_invalid: true,
    });
  });

  it("adds, edits, moves and removes steps", async () => {
    const user = userEvent.setup();
    let latest: RecipeStep[] = [];
    render(<Harness onSteps={(s) => (latest = s)} />);

    await user.selectOptions(screen.getByLabelText("New step"), "sort");
    await user.click(screen.getByRole("button", { name: "Add step" }));
    await user.selectOptions(screen.getByLabelText("Column (step 1)"), "city");
    await user.selectOptions(screen.getByLabelText("New step"), "drop_duplicates");
    await user.click(screen.getByRole("button", { name: "Add step" }));
    expect(latest).toEqual([
      { op: "sort", column: "city", descending: false },
      { op: "drop_duplicates" },
    ]);

    await user.click(screen.getByRole("button", { name: "Move step 2 up" }));
    expect(latest.map((s) => s.op)).toEqual(["drop_duplicates", "sort"]);

    await user.click(screen.getByRole("button", { name: "Remove step 1" }));
    expect(latest).toEqual([{ op: "sort", column: "city", descending: false }]);
  });

  it("lists ticked columns in the order they were ticked, and turns empty bounds into null", async () => {
    const user = userEvent.setup();
    let latest: RecipeStep[] = [];
    render(
      <Harness
        initial={[newStep("drop_columns"), newStep("filter_range")]}
        onSteps={(s) => (latest = s)}
      />,
    );
    const columns = within(screen.getByRole("group", { name: "Columns (step 1)" }));
    await user.click(columns.getByRole("checkbox", { name: "temp_c" }));
    await user.click(columns.getByRole("checkbox", { name: "city" }));
    expect(latest[0]).toEqual({ op: "drop_columns", columns: ["temp_c", "city"] });
    const min = screen.getByLabelText("Minimum (optional) (step 2)");
    await user.type(min, "5");
    expect(latest[1]).toMatchObject({ min: "5" });
    await user.clear(min);
    expect(latest[1]).toMatchObject({ min: null });
  });

  it("loads pasted JSON and refuses an unknown step", async () => {
    const user = userEvent.setup();
    let latest: RecipeStep[] = [];
    render(<Harness onSteps={(s) => (latest = s)} />);
    await user.click(screen.getByText(/Recipe as JSON/));
    const box = screen.getByLabelText("Recipe JSON");
    await user.clear(box);
    await user.click(box);
    await user.paste('{"steps":[{"op":"drop_duplicates"}]}');
    await user.click(screen.getByRole("button", { name: "Load JSON" }));
    expect(latest).toEqual([{ op: "drop_duplicates" }]);

    await user.clear(box);
    await user.paste('{"steps":[{"op":"mean_fill"}]}');
    await user.click(screen.getByRole("button", { name: "Load JSON" }));
    expect(screen.getByRole("alert")).toHaveTextContent('Unknown step "mean_fill"');
  });

  it("parses a bare list too", () => {
    expect(parseRecipeJson('[{"op":"sort","column":"a"}]')).toEqual([{ op: "sort", column: "a" }]);
    expect(() => parseRecipeJson("{}")).toThrow();
  });

  it("keeps pasted names exactly, with outer spaces or line breaks", async () => {
    const user = userEvent.setup();
    let latest: RecipeStep[] = [];
    render(<Harness onSteps={(s) => (latest = s)} />);
    await user.click(screen.getByText(/Recipe as JSON/));
    const box = screen.getByLabelText("Recipe JSON");
    await user.clear(box);
    await user.click(box);
    await user.paste('{"steps":[{"op":"drop_columns","columns":[" city ","","a\\nb"]}]}');
    await user.click(screen.getByRole("button", { name: "Load JSON" }));
    // Sent exactly as pasted: a trimmed name could be another column.
    expect(latest).toEqual([{ op: "drop_columns", columns: [" city ", "", "a\nb"] }]);
    // Both are ticked in the list, beside the file's own columns, and unticking takes only one.
    const ticked = screen.getAllByRole("checkbox", { checked: true });
    expect(ticked).toHaveLength(2);
    await user.click(ticked[0]!);
    expect(latest).toEqual([{ op: "drop_columns", columns: ["", "a\nb"] }]);
  });

  it("refuses a field of the wrong type with the step's number", () => {
    expect(() =>
      parseRecipeJson('[{"op":"drop_duplicates"},{"op":"drop_columns","columns":"city"}]'),
    ).toThrow('Step 2 (drop_columns): "columns" must be a list of texts.');
    expect(() => parseRecipeJson('[{"op":"sort","column":3}]')).toThrow('"column" must be a text');
    expect(() => parseRecipeJson('[{"op":"toString"}]')).toThrow("Unknown step");
  });
});
