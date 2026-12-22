import { describeError } from "./client";

describe("describeError", () => {
  it("passes through string details", () => {
    expect(describeError("Use method='Radau'", 422)).toBe("Use method='Radau'");
  });

  it("formats FastAPI validation errors with field paths", () => {
    const detail = [
      { loc: ["body", "parameters", "mass"], msg: "Input should be greater than 0" },
      { loc: ["body", "parameters"], msg: "Value error, zero flight time" },
    ];
    expect(describeError(detail, 422)).toBe(
      "parameters.mass: Input should be greater than 0; parameters: zero flight time",
    );
  });

  it("names the cleaning step and box that were left blank", () => {
    const at = (type: string, ...loc: (string | number)[]) => [
      { type, loc: ["body", "recipe", "steps", ...loc], msg: "List should have at least 1 item" },
    ];
    expect(describeError(at("too_short", 0, "select_columns", "columns"), 422)).toBe(
      'Step 1: fill in "columns"',
    );
    expect(describeError(at("string_too_short", 2, "rename_column", "to"), 422)).toBe(
      'Step 3: fill in "to"',
    );
    // A list that is too short elsewhere keeps its own path and message.
    expect(
      describeError([{ type: "too_short", loc: ["body", "points"], msg: "At least 3" }], 422),
    ).toBe("points: At least 3");
  });

  it("falls back to the status code", () => {
    expect(describeError(undefined, 500)).toBe("Request failed with status 500");
  });
});
