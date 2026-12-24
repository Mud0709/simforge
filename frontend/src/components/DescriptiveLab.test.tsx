import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { decimalCommaWarning, parseValues } from "@/lib/foundations/quant/descriptive";
import { DescriptiveLab } from "./DescriptiveLab";
import { STALE_INPUTS_NOTE } from "./Workspace";

// Plotly needs a real browser; the E2E test draws the chart.
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}));

// A hand-made response (a shape fixture) for 12 15 15 17 18 20 21 23 24 41, worked by hand:
// mean 20.6, median 19, mode 15 (twice); IB Q1 15, Q3 23, IQR 8, fences 3 and 35, outlier 41;
// interpolated Q1 15.5, Q3 22.5; sigma^2 59.04, s^2 65.6. With y = -2x + 1 the IB Q1 of y is
// -2(23) + 1 = -45. None of these numbers is produced by the code under test.
const META = {
  run_id: "desc-run-1",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "d".repeat(64),
  output_digest: "e".repeat(64),
  simforge_version: "0.1.0",
  git_commit: "abc",
  python_implementation: "CPython",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  cpu: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const DATA = [12, 15, 15, 17, 18, 20, 21, 23, 24, 41];
const T = { mean: -40.2, median: -37, q1: -45, q3: -29, iqr: 16, standard_deviation: 15.36 };
const SAMPLE = {
  model: {
    id: "quant.foundations.descriptive",
    version: "1.0.0",
    name: "Describing data the IB way",
    description: "",
  },
  units: {},
  assumptions: [{ id: "ib_quartiles", statement: "IB quartiles statement" }],
  values: DATA,
  n: 10,
  sorted_values: DATA,
  mean: 20.6,
  median: 19,
  modes: [15],
  mode_count: 2,
  min: 12,
  max: 41,
  range: 29,
  ib: {
    q1: 15,
    q3: 23,
    iqr: 8,
    variance: 59.04,
    standard_deviation: 7.68,
    lower_fence: 3,
    upper_fence: 35,
    outliers: [41],
    whisker_low: 12,
    whisker_high: 24,
  },
  interpolated: { q1: 15.5, q3: 22.5, iqr: 7, variance: 65.6, standard_deviation: 8.1 },
  class_width: null,
  grouped: {
    class_width: 20,
    boundaries: [0, 20, 40, 60],
    midpoints: [10, 30, 50],
    frequencies: [5, 4, 1],
    cumulative: [0, 5, 9, 10],
    modal_classes: [0],
    estimated_mean: 22,
    estimated_median: 20,
    estimated_q1: 10,
    estimated_q3: 32.5,
  },
  scale: -2,
  shift: 1,
  transformed: T,
  predicted: T,
  checks: [
    {
      id: "transform_location",
      label: "transform label",
      value: 0,
      threshold: 0,
      passed: true,
      kind: "exact_identity",
      note: "n",
    },
  ],
  method_note: "method note",
  metadata: META,
};

function mockApi(sim: unknown = SAMPLE, status = 200) {
  const fetchMock = vi.fn((url: string) => {
    const ok = String(url).endsWith("/descriptive/run");
    return Promise.resolve(
      new Response(JSON.stringify(ok ? sim : { detail: "unexpected" }), {
        status: ok ? status : 500,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const posts = (m: ReturnType<typeof mockApi>) =>
  m.mock.calls.filter((c) => String(c[0]).endsWith("/run"));
const bodyOf = (call: unknown[]) =>
  JSON.parse(((call[1] ?? {}) as RequestInit).body as string) as Record<string, unknown>;
const results = () => within(screen.getByRole("region", { name: "Results" }));

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("parseValues", () => {
  it("reads commas, spaces, semicolons and new lines", () => {
    expect(parseValues("1, 2;3\n4  5")).toEqual({ values: [1, 2, 3, 4, 5], error: null });
  });
  it("names the first value that is not a number", () => {
    expect(parseValues("1, x, 3").error).toMatch(/Value 2 \("x"\)/);
    expect(parseValues("1, 0x1F").error).toMatch(/not a decimal/);
    expect(parseValues("1e3, -.5, 2.").values).toEqual([1000, -0.5, 2]);
    expect(parseValues("0, 1e-101").error).toMatch(/below/);
  });
  it("needs two values and refuses more than 1000 or beyond 1e12", () => {
    expect(parseValues("5").error).toMatch(/at least 2/);
    expect(parseValues(Array(1001).fill("1").join(",")).error).toMatch(/At most 1000/);
    expect(parseValues("1, 2e12").error).toMatch(/beyond/);
  });
});

describe("decimalCommaWarning", () => {
  it("warns when commas sit between digits and spaces or semicolons separate values", () => {
    expect(decimalCommaWarning("1,5 2,5 3,5")).toMatch(/write 1\.5/);
    expect(decimalCommaWarning("1,5; 2,5")).toMatch(/separates two values/);
    expect(parseValues("1,5 2,5").values).toEqual([1, 5, 2, 5]); // still read as four values
  });
  it("stays quiet for ordinary lists", () => {
    expect(decimalCommaWarning("1,2,3,4")).toBeNull(); // commas alone: a plain list
    expect(decimalCommaWarning("1, 2, 3")).toBeNull(); // no comma between two digits
    expect(decimalCommaWarning("1.5 2.5")).toBeNull();
    expect(decimalCommaWarning("1,2, 3")).toBeNull(); // comma then space: a separator
  });
});

describe("DescriptiveLab", () => {
  it("sends the typed values and the transformation", async () => {
    const m = mockApi();
    render(<DescriptiveLab />);
    const box = screen.getByLabelText("Values");
    await userEvent.clear(box);
    await userEvent.type(box, "3, 1, 2");
    await userEvent.clear(screen.getByLabelText(/^Multiply by a/));
    await userEvent.type(screen.getByLabelText(/^Multiply by a/), "-2");
    await userEvent.click(screen.getByRole("button", { name: "Describe the data" }));
    await screen.findByText(/Run complete/);
    expect(bodyOf(posts(m)[0]!)).toEqual({ values: [3, 1, 2], scale: -2, shift: 0 });
  });

  it("blocks bad data without calling the server", async () => {
    const m = mockApi();
    render(<DescriptiveLab />);
    const box = screen.getByLabelText("Values");
    await userEvent.clear(box);
    await userEvent.type(box, "4");
    await userEvent.click(screen.getByRole("button", { name: "Describe the data" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 2/);
    expect(posts(m)).toHaveLength(0);
  });

  it("shows both conventions, the outliers and the transformation rule for a < 0", async () => {
    mockApi();
    render(<DescriptiveLab />);
    await userEvent.click(screen.getByRole("button", { name: "Describe the data" }));
    await screen.findByText(/Run complete/);
    const q1 = within(results().getByRole("row", { name: /^Lower quartile/ }));
    expect(q1.getByText("15")).toBeInTheDocument();
    expect(q1.getByText("15.5")).toBeInTheDocument();
    expect(results().getByRole("row", { name: /^Mode/ })).toHaveTextContent("15 (2 times each)");
    expect(results().getByTestId("outliers")).toHaveTextContent(/= 35\): 41\./);
    const tq1 = results().getByRole("row", { name: /^Q₁/ });
    expect(tq1).toHaveTextContent("-45");
    expect(tq1).toHaveTextContent(/a Q₃ \+ b/);
  });

  it("shows the server's message when the request is refused", async () => {
    mockApi({ detail: "value 2 is 1e+13" }, 422);
    render(<DescriptiveLab />);
    await userEvent.click(screen.getByRole("button", { name: "Describe the data" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/value 2/);
  });

  it("marks the result stale when the data change after a run", async () => {
    mockApi();
    render(<DescriptiveLab />);
    await userEvent.click(screen.getByRole("button", { name: "Describe the data" }));
    await screen.findByText(/Run complete/);
    expect(screen.queryByText(STALE_INPUTS_NOTE)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Values"), ", 7");
    expect(screen.getAllByText(STALE_INPUTS_NOTE).length).toBeGreaterThan(0);
  });
});
