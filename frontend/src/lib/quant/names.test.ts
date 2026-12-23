import { describe, expect, it } from "vitest";

import { columnsAfter } from "./names";

describe("columnsAfter", () => {
  const columns = ["day", "GDP, US$", "notes"];

  it("leaves the names alone with no steps, or with steps that touch only rows", () => {
    expect(columnsAfter(columns, [{ op: "drop_duplicates" }])).toEqual(columns);
  });

  it("follows a rename, so a later step and a later page can pick the new name", () => {
    expect(
      columnsAfter(columns, [
        { op: "rename_column", column: "GDP, US$", to: "gdp" },
        { op: "drop_columns", columns: ["notes"] },
      ]),
    ).toEqual(["day", "gdp"]);
  });

  it("keeps the order the recipe asks for", () => {
    expect(columnsAfter(columns, [{ op: "select_columns", columns: ["notes", "day"] }])).toEqual([
      "notes",
      "day",
    ]);
  });

  it("ignores a step that is still being filled in", () => {
    expect(
      columnsAfter(columns, [
        { op: "rename_column", column: "day", to: "" },
        { op: "select_columns", columns: [] },
      ]),
    ).toEqual(columns);
  });
});
