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
    expect(describeError(detail, 422)).toBe("mass must be greater than 0; zero flight time");
  });

  it("says a setting's name as the page does, and leaves the reader's own words alone", () => {
    expect(
      describeError(
        [
          {
            loc: ["body", "parameters"],
            msg: "Value error, launch_angle_deg = 0 with launch_height = 0 gives zero flight time",
          },
          { loc: ["body", "discs", 0, "drag_coefficient"], msg: "Input should be at least 0" },
        ],
        422,
      ),
    ).toBe(
      "launch angle = 0 with launch height = 0 gives zero flight time; " +
        "discs 1 drag coefficient must be at least 0",
    );
    const own = "Column 'income_gbp' is not in economy.nk3_mc, and v_t is a symbol";
    expect(describeError(own, 400)).toBe(own);
  });

  it("says a limit in plain words, with the page's name for a symbol", () => {
    const say = (field: string, msg: string) => describeError([{ loc: ["body", field], msg }], 422);
    expect(say("rho", "Input should be less than or equal to 0.99")).toBe(
      "correlation ρ must be at most 0.99",
    );
    expect(say("n", "Input should be greater than or equal to 4")).toBe(
      "number of values n must be at least 4",
    );
    expect(
      say("seed", "Input should be a valid integer, got a number with a fractional part"),
    ).toBe("seed must be a whole number");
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
