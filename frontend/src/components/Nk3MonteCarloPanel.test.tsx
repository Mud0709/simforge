/**
 * Roadmap 3.6, slice 3: the "Monte Carlo" panel on /economy/nk3
 * (docs/plans/ROADMAP_3_6_PLAN.md, D2, D6, D8; slice 3 acceptance). Mirrors Nk3SchoolsPanel.test.tsx.
 *
 * What is fixed here (the plan leaves the labels open; they are those of the shipped panel):
 * - `Nk3MonteCarloPanel` takes `parameters` (the NK form's five numbers, sent as they are) and an
 *   optional `initial` = {shocks: [{kind, persistence, sigma}], horizon, n_paths, seed}, all typed
 *   text (a reopened run). It is a `<section>` named by its h2 "Monte Carlo".
 * - Controls: one `fieldset` "Random shock n" per shock (select "Kind (shock n)" with the values
 *   demand | fiscal | monetary | cost_push, inputs "Persistence ρ (shock n)" and "Standard
 *   deviation σ (shock n)"), button "Add a random shock" (hidden at 4 shocks), button "Remove
 *   shock n" (only when there is more than one), inputs "Number of paths N", "Monte Carlo
 *   horizon" and "Seed", buttons "New seed" and "Run Monte Carlo". Defaults: one demand shock,
 *   ρ 0.8, σ 1, N 2000, horizon 40, seed 12345 (plan D2, D3, D8).
 * - Request: POST /api/v1/economy/nk3/monte-carlo/simulate with {parameters, shocks:[{kind,
 *   persistence, sigma}], horizon, n_paths, seed}, every number sent as a number. An invalid
 *   field is `aria-invalid="true"` after Run; a duplicate kind and an over-size horizon x paths
 *   show a `role="alert"`; nothing is sent.
 * - After a run: four charts titled "Output gap x", "Inflation gap π̃", "Real-rate gap r̃",
 *   "Unemployment gap ũ"; each holds the estimated bands (5, 25, 50, 75, 95 % sample quantiles,
 *   named with "estimate"), the five sample paths, and exactly two traces named with "exact"
 *   (the exact 90 % band, dashed); `data-testid="mc-tag"` says "Monte Carlo estimate (N .., seed
 *   ..)"; `table aria-label="Final period: estimates and exact values"` has one row per series
 *   whose column headers say "estimate" or "exact"; the checks table labels kinds.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { MonteCarloResponse, Nk3Parameters } from "@/lib/api/client";
import { Nk3MonteCarloPanel } from "./Nk3MonteCarloPanel";

// Plotly needs a real browser; the mock keeps the traces it was handed (as JSON in an attribute).
vi.mock("./GraphTabs", async () => await import("./GraphTabs.all"));
vi.mock("./PlotlyChart", () => ({
  PlotlyChart: ({ title, data }: { title: string; data: unknown }) => (
    <div role="img" aria-label={title} data-traces={JSON.stringify(data)} />
  ),
}));

type Trace = { name?: string; x?: number[]; y?: number[]; line?: { dash?: string } };
const traces = (title: string): Trace[] =>
  JSON.parse(screen.getByRole("img", { name: title }).getAttribute("data-traces")!) as Trace[];
const sameY = (a: number[] | undefined, b: number[]) => JSON.stringify(a) === JSON.stringify(b);

// Parameters of the NK form that no default uses (the panel must send these, not defaults).
const PARAMS: Nk3Parameters = { a: 1.3, kappa: 0.45, phi_pi: 0.65, phi_x: 0.15, beta: 2.2 };

// ---------- a small hand-made response (display only, not computed by any model) ----------
// Horizon 3, N = 500, seed 777. Every series/field has its own numbers, so a swapped or merged
// trace or table cell would show. Values are binary fractions (exact in doubles, few digits), so
// the text the page shows is written out by hand below.
const PERIODS = [1, 2, 3];
const KEYS = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
const TITLES = ["Output gap x", "Inflation gap π̃", "Real-rate gap r̃", "Unemployment gap ũ"];
const FINAL = {
  output_gap: {
    mc_mean: 0.0125,
    mc_sd: 1.875,
    mc_q05: -3.25,
    mc_q50: 0.0625,
    mc_q95: 3.125,
    exact_sd: 1.75,
    coverage_90_count: 451,
  },
  inflation_gap: {
    mc_mean: -0.0375,
    mc_sd: 0.9375,
    mc_q05: -1.5625,
    mc_q50: -0.03125,
    mc_q95: 1.4375,
    exact_sd: 0.875,
    coverage_90_count: 447,
  },
  rate_gap: {
    mc_mean: 0.0875,
    mc_sd: 2.5,
    mc_q05: -4.125,
    mc_q50: 0.1875,
    mc_q95: 4.0625,
    exact_sd: 2.375,
    coverage_90_count: 455,
  },
  unemployment_gap: {
    mc_mean: -0.00625,
    mc_sd: 0.90625,
    mc_q05: -1.6875,
    mc_q50: -0.0078125,
    mc_q95: 1.59375,
    exact_sd: 0.8125,
    coverage_90_count: 449,
  },
};
// What the table must show for each series (hand-written from FINAL, 6 significant figures).
const SHOWN = {
  output_gap: { mean: "0.0125", sd: "1.875", exactSd: "1.75", inside: "451" },
  inflation_gap: { mean: "-0.0375", sd: "0.9375", exactSd: "0.875", inside: "447" },
  rate_gap: { mean: "0.0875", sd: "2.5", exactSd: "2.375", inside: "455" },
  unemployment_gap: { mean: "-0.00625", sd: "0.90625", exactSd: "0.8125", inside: "449" },
};
const norm = (s: string | null) => (s ?? "").replace(/−/g, "-").replace(/\s+/g, " ").trim();
const ramp = (last: number) => [last / 4, last / 2, last];
const scale = (k: number) => k + 1;
const bands = (k: number) => {
  const f = FINAL[KEYS[k]!];
  const s = scale(k);
  return {
    mean: ramp(f.mc_mean),
    sd: ramp(f.mc_sd),
    q05: ramp(f.mc_q05),
    q25: ramp(-0.625 * s),
    q50: ramp(f.mc_q50),
    q75: ramp(0.75 * s),
    q95: ramp(f.mc_q95),
    exact_sd: ramp(f.exact_sd),
    exact_lower_90: ramp(-2.875 * s),
    exact_upper_90: ramp(2.9375 * s),
    coverage_90: [0.9, 0.9375, f.coverage_90_count / 500],
  };
};
const samplePaths = (k: number) =>
  [1, 2, 3, 4, 5].map((p) => [0.25 * p * scale(k), -0.125 * p * scale(k), 0.5 * p * scale(k)]);

function response(over: Record<string, unknown> = {}): MonteCarloResponse {
  return {
    model: {
      id: "economy.nk3.monte_carlo",
      version: "1.0.0",
      name: "NK Monte Carlo",
      description: "",
    },
    metadata: { run_id: "0123abcd-0000-0000-0000-000000000000" },
    parameters: PARAMS,
    shocks: [{ kind: "demand", persistence: 0.8, sigma: 1 }],
    horizon: 3,
    n_paths: 500,
    seed: 777,
    generator: "PCG64(SeedSequence(seed))",
    draw_order: "standard_normal((K, H, N))",
    numpy_version: "2.1.0",
    periods: PERIODS,
    units: { period: "periods", output_gap: "log points" },
    assumptions: [],
    equations: [],
    series: Object.fromEntries(KEYS.map((k, i) => [k, bands(i)])),
    sample_paths: Object.fromEntries(KEYS.map((k, i) => [k, samplePaths(i)])),
    summary: { ...FINAL, n_paths: 500 },
    checks: [
      {
        id: "S-C1",
        label: "Sample mean of x within its Gaussian bound",
        value: 0.7,
        threshold: 4.8917,
        passed: true,
        kind: "statistical_test",
        note: "false alarm 1e-6",
      },
      {
        id: "is_residual",
        label: "IS residual",
        value: 0,
        threshold: 1e-12,
        passed: true,
        kind: "exact_identity",
        note: "n",
      },
    ],
    method_note: "Method note text.",
    illustrative_note: "Illustrative model output, not a forecast.",
    ...over,
  } as unknown as MonteCarloResponse;
}

/** Every POST answers `post` (a body, or a status+body); the panel makes no GET. */
function mockApi(post: unknown = response(), status = 200) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(
      new Response(JSON.stringify(post), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}
const posts = (fn: ReturnType<typeof mockApi>) =>
  fn.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const bodyOf = (fn: ReturnType<typeof mockApi>, n = 0) =>
  JSON.parse((posts(fn)[n]![1] as RequestInit).body as string);

afterEach(() => vi.unstubAllGlobals());

const panel = (props: Parameters<typeof Nk3MonteCarloPanel>[0] = { parameters: PARAMS }) =>
  render(<Nk3MonteCarloPanel {...props} />);
const group = (n: number) => screen.getByRole("group", { name: `Random shock ${n}` });
const groups = () => screen.getAllByRole("group", { name: /^Random shock \d+$/ });
const N_FIELD = () => screen.getByLabelText(/^Number of paths/);
const H_FIELD = () => screen.getByLabelText(/^Horizon/);
const SEED_FIELD = () => screen.getByLabelText(/^Seed/);
const rho = (n: number) => within(group(n)).getByLabelText(/^Persistence/);
const sigma = (n: number) => within(group(n)).getByLabelText(/^Standard deviation/);
const kind = (n: number) => within(group(n)).getByLabelText(/^Kind/) as HTMLSelectElement;
async function type(el: HTMLElement, value: string) {
  await userEvent.clear(el);
  if (value) await userEvent.type(el, value);
}
const run = () => userEvent.click(screen.getByRole("button", { name: "Run Monte Carlo" }));
const add = () => userEvent.click(screen.getByRole("button", { name: "Add a random shock" }));
const finalTable = () => screen.findByRole("table", { name: /^Final period/ });

describe("Nk3MonteCarloPanel: the form and the request", () => {
  it("is a region 'Monte Carlo' with the defaults of the plan and no results before a run", () => {
    mockApi();
    panel();
    expect(screen.getByRole("region", { name: "Monte Carlo" })).toBeInTheDocument();
    expect(groups()).toHaveLength(1);
    expect(kind(1).value).toBe("demand");
    expect(rho(1)).toHaveValue("0.8");
    expect(sigma(1)).toHaveValue("1");
    expect(N_FIELD()).toHaveValue("2000");
    expect(H_FIELD()).toHaveValue("40");
    expect(SEED_FIELD()).toHaveValue("12345");
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("POSTs the defaults with the parameters of the props, numbers as numbers", async () => {
    const fn = mockApi();
    panel();
    await run();
    await finalTable();
    expect(posts(fn)).toHaveLength(1);
    expect(posts(fn)[0]![0]).toBe("/api/v1/economy/nk3/monte-carlo/simulate");
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      shocks: [{ kind: "demand", persistence: 0.8, sigma: 1 }],
      horizon: 40,
      n_paths: 2000,
      seed: 12345,
    });
  });

  it("sends the typed shocks (kind, rho, sigma), horizon, number of paths and seed", async () => {
    const fn = mockApi();
    panel();
    await userEvent.selectOptions(kind(1), "fiscal");
    await type(rho(1), "0.6");
    await type(sigma(1), "2.5");
    await add();
    await userEvent.selectOptions(kind(2), "monetary");
    await type(rho(2), "0.35");
    await type(sigma(2), "0.4");
    await type(N_FIELD(), "500");
    await type(H_FIELD(), "30");
    await type(SEED_FIELD(), "987654321");
    await run();
    await finalTable();
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      shocks: [
        { kind: "fiscal", persistence: 0.6, sigma: 2.5 },
        { kind: "monetary", persistence: 0.35, sigma: 0.4 },
      ],
      horizon: 30,
      n_paths: 500,
      seed: 987654321,
    });
    expect(bodyOf(fn).shocks).toHaveLength(2);
  });

  it("accepts the limits themselves: rho 0.95, sigma 10, N 100, H 2, seed 0; then H x N = 10^6 and seed 2^53 - 1", async () => {
    const fn = mockApi();
    panel();
    await type(rho(1), "0.95");
    await type(sigma(1), "10");
    await type(N_FIELD(), "100");
    await type(H_FIELD(), "2");
    await type(SEED_FIELD(), "0");
    await run();
    await finalTable();
    expect(bodyOf(fn)).toMatchObject({
      n_paths: 100,
      horizon: 2,
      seed: 0,
      shocks: [{ sigma: 10 }],
    });
    await type(N_FIELD(), "20000");
    await type(H_FIELD(), "50"); // 50 x 20000 = 10^6 exactly: allowed
    await type(SEED_FIELD(), "9007199254740991");
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(2));
    expect(bodyOf(fn, 1)).toMatchObject({ n_paths: 20000, horizon: 50, seed: 9007199254740991 });
  });

  it("accepts rho 0.9 for cost-push, and takes the 0.95 cap back when the kind changes", async () => {
    const fn = mockApi();
    panel();
    await userEvent.selectOptions(kind(1), "cost_push");
    await type(rho(1), "0.9");
    await run();
    await finalTable();
    expect(bodyOf(fn).shocks[0]).toMatchObject({ kind: "cost_push", persistence: 0.9 });
    // 0.93 is fine for fiscal (cap 0.95) but not for cost-push (cap 0.9, 3.3 D3).
    await type(rho(1), "0.93");
    await run();
    expect(rho(1)).toHaveAttribute("aria-invalid", "true");
    await userEvent.selectOptions(kind(1), "fiscal");
    await run();
    await vi.waitFor(() => expect(posts(fn)).toHaveLength(2));
    expect(bodyOf(fn, 1).shocks[0]).toMatchObject({ kind: "fiscal", persistence: 0.93 });
  });

  it("shows the server's 422 message and no results", async () => {
    mockApi({ detail: "unstable parameters: lower kappa" }, 422);
    panel();
    await run();
    expect(await screen.findByRole("alert")).toHaveTextContent(/unstable parameters: lower kappa/);
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("Nk3MonteCarloPanel: validation blocks the request (plan D2, D8)", () => {
  // [what, field, typed]; each is refused client-side, nothing is sent.
  it.each([
    ["sigma 0 (σ must be at least 1e-6)", () => sigma(1), "0"],
    ["sigma below 1e-6", () => sigma(1), "1e-7"],
    ["sigma negative", () => sigma(1), "-1"],
    ["sigma above 10", () => sigma(1), "10.5"],
    ["sigma empty", () => sigma(1), ""],
    ["sigma not a number", () => sigma(1), "abc"],
    ["rho above the 0.95 cap", () => rho(1), "0.96"],
    ["rho negative", () => rho(1), "-0.1"],
    ["rho empty", () => rho(1), ""],
    ["seed not whole (1.5)", () => SEED_FIELD(), "1.5"],
    ["seed in exponent form (1e5)", () => SEED_FIELD(), "1e5"],
    ["seed negative", () => SEED_FIELD(), "-1"],
    ["seed 2^53 (one above the safe range)", () => SEED_FIELD(), "9007199254740992"],
    ["seed far above 2^53", () => SEED_FIELD(), "99999999999999999999"],
    ["seed empty", () => SEED_FIELD(), ""],
    ["seed not a number", () => SEED_FIELD(), "abc"],
    ["N below 100", () => N_FIELD(), "99"],
    ["N above 20000", () => N_FIELD(), "20001"],
    ["N not whole", () => N_FIELD(), "150.5"],
    ["horizon below 2", () => H_FIELD(), "1"],
    ["horizon above 200", () => H_FIELD(), "201"],
    ["horizon not whole", () => H_FIELD(), "10.5"],
  ])("%s", async (_what, field, typed) => {
    const fn = mockApi();
    panel();
    await type(field(), typed);
    await run();
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("rho 0.91 for cost-push (the cap is 0.9, not 0.95) is refused", async () => {
    const fn = mockApi();
    panel();
    await userEvent.selectOptions(kind(1), "cost_push");
    await type(rho(1), "0.91");
    await run();
    expect(rho(1)).toHaveAttribute("aria-invalid", "true");
    expect(posts(fn)).toHaveLength(0);
  });

  it("two shocks of the same kind are refused with an alert", async () => {
    const fn = mockApi();
    panel();
    await add();
    await userEvent.selectOptions(kind(2), "demand"); // shock 1 is demand too
    await run();
    expect(screen.getByRole("alert")).toHaveTextContent(/kind|once|same/i);
    expect(posts(fn)).toHaveLength(0);
    // Making the kinds different clears the refusal and the run goes through.
    await userEvent.selectOptions(kind(2), "monetary");
    await run();
    await finalTable();
    expect(posts(fn)).toHaveLength(1);
  });

  it("horizon x paths above 10^6 is refused with an alert naming horizon or paths", async () => {
    const fn = mockApi();
    panel();
    await type(H_FIELD(), "200");
    await type(N_FIELD(), "5001"); // 1 000 200: each field is in range, the product is not
    await run();
    expect(screen.getByRole("alert")).toHaveTextContent(/horizon|paths/i);
    expect(posts(fn)).toHaveLength(0);
    await type(N_FIELD(), "5000"); // exactly 10^6
    await run();
    await finalTable();
    expect(bodyOf(fn)).toMatchObject({ horizon: 200, n_paths: 5000 });
  });
});

describe("Nk3MonteCarloPanel: shock rows", () => {
  it("adds up to four shocks of four different kinds, then hides the add button", async () => {
    mockApi();
    panel();
    expect(screen.queryByRole("button", { name: /^Remove shock/ })).toBeNull();
    for (let i = 0; i < 3; i++) await add();
    expect(groups()).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "Add a random shock" })).toBeNull();
    // Each kind at most once: four shocks can only be the four kinds.
    expect(new Set([1, 2, 3, 4].map((n) => kind(n).value))).toEqual(
      new Set(["demand", "fiscal", "monetary", "cost_push"]),
    );
  });

  it("removes a shock, renumbers the rest, brings the add button back, and sends the rest", async () => {
    const fn = mockApi();
    panel();
    await add();
    await add();
    await userEvent.selectOptions(kind(1), "fiscal");
    await userEvent.selectOptions(kind(2), "monetary");
    await userEvent.selectOptions(kind(3), "cost_push");
    await type(sigma(3), "3");
    await userEvent.click(screen.getByRole("button", { name: "Remove shock 2" }));
    expect(groups()).toHaveLength(2);
    expect(kind(1).value).toBe("fiscal");
    expect(kind(2).value).toBe("cost_push");
    expect(sigma(2)).toHaveValue("3");
    expect(screen.getByRole("button", { name: "Add a random shock" })).toBeInTheDocument();
    await run();
    await finalTable();
    expect(bodyOf(fn).shocks.map((s: { kind: string }) => s.kind)).toEqual(["fiscal", "cost_push"]);
  });

  it("removes down to one shock, then offers no remove button", async () => {
    mockApi();
    panel();
    await add();
    await userEvent.click(screen.getByRole("button", { name: "Remove shock 1" }));
    expect(groups()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Remove shock/ })).toBeNull();
  });
});

describe("Nk3MonteCarloPanel: New seed (plan D8)", () => {
  it("writes a whole number in [0, 2^53 - 1] into the field, each time, and the run sends it", async () => {
    const fn = mockApi();
    panel();
    const seen = new Set<string>();
    for (let i = 0; i < 25; i++) {
      await userEvent.click(screen.getByRole("button", { name: "New seed" }));
      const v = (SEED_FIELD() as HTMLInputElement).value;
      expect(v).toMatch(/^\d+$/);
      expect(Number.isSafeInteger(Number(v))).toBe(true);
      expect(Number(v)).toBeGreaterThanOrEqual(0);
      expect(Number(v)).toBeLessThanOrEqual(2 ** 53 - 1);
      seen.add(v);
    }
    // 25 draws from 2^53 values: all equal would mean it does not draw anything new.
    expect(seen.size).toBeGreaterThan(1);
    const shown = (SEED_FIELD() as HTMLInputElement).value;
    await run();
    await finalTable();
    expect(SEED_FIELD()).toHaveAttribute("aria-invalid", "false");
    expect(bodyOf(fn).seed).toBe(Number(shown));
  });

  it("replaces an invalid seed with a valid one", async () => {
    mockApi();
    panel();
    await type(SEED_FIELD(), "1.5");
    await run();
    expect(SEED_FIELD()).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByRole("button", { name: "New seed" }));
    expect(SEED_FIELD()).toHaveAttribute("aria-invalid", "false");
  });
});

describe("Nk3MonteCarloPanel: results", () => {
  async function ran() {
    const fn = mockApi();
    panel();
    await type(N_FIELD(), "500");
    await type(H_FIELD(), "3");
    await type(SEED_FIELD(), "777");
    await run();
    const table = await finalTable();
    return { fn, table };
  }

  it("labels every Monte Carlo number with N and the seed, and says the bands are pointwise", async () => {
    const { table } = await ran();
    const tag = norm(screen.getByTestId("mc-tag").textContent);
    expect(tag).toMatch(/Monte Carlo estimate/);
    expect(tag).toMatch(/N\D*500\b/);
    expect(tag).toMatch(/seed\D*777\b/);
    expect(tag).toMatch(/exact/i); // the dashed lines are named as exact in the same note
    expect(tag).toMatch(/pointwise/i); // D6: the page says a pointwise band is not a whole-path band
    // The table's caption repeats N and the seed.
    const caption = norm(within(table).getByRole("caption", { hidden: true }).textContent);
    expect(caption).toMatch(/500/);
    expect(caption).toMatch(/777/);
    expect(caption).toMatch(/Period 3\b/);
  });

  it("the final-period table: one row per series, estimates and exact values in separate labelled columns", async () => {
    const { table } = await ran();
    const heads = within(table)
      .getAllByRole("columnheader")
      .map((h) => norm(h.textContent));
    // Every column other than the series name is an estimate or exact, never unlabelled.
    for (const h of heads.slice(1)) expect(h).toMatch(/estimate|exact/i);
    const col = (re: RegExp) => heads.findIndex((h) => re.test(h)) - 1; // td index (row header first)
    const iMean = col(/mean.*estimate/i);
    const iMeanExact = col(/mean.*exact/i);
    const iSd = col(/^sd.*estimate/i);
    const iSdExact = col(/^sd.*exact/i);
    const iInside = col(/inside|coverage/i);
    for (const i of [iMean, iMeanExact, iSd, iSdExact, iInside])
      expect(i).toBeGreaterThanOrEqual(0);
    expect(new Set([iMean, iMeanExact, iSd, iSdExact, iInside]).size).toBe(5);
    const labels = ["Output gap x", "Inflation gap π̃", "Real-rate gap r̃", "Unemployment gap ũ"];
    KEYS.forEach((k, i) => {
      const row = within(table).getByRole("rowheader", { name: labels[i]! }).closest("tr")!;
      const cells = within(row)
        .getAllByRole("cell")
        .map((c) => norm(c.textContent));
      expect(cells[iMean]).toBe(SHOWN[k].mean);
      expect(cells[iMeanExact]).toBe("0"); // exact: zero-mean shocks, a linear model (R3)
      expect(cells[iSd]).toBe(SHOWN[k].sd);
      expect(cells[iSdExact]).toBe(SHOWN[k].exactSd); // the exact sd, not the estimate
      expect(cells[iInside]).toContain(SHOWN[k].inside);
      expect(cells[iInside]).toContain("500");
    });
  });

  it("draws four charts, each with the estimated bands, the five sample paths and the exact 90 % band dashed", async () => {
    await ran();
    expect(screen.getAllByRole("img")).toHaveLength(4);
    TITLES.forEach((title, k) => {
      const t = traces(title);
      const b = bands(k);
      // The five quantile traces (5, 25, 50, 75, 95 %) against the periods.
      for (const key of ["q05", "q25", "q50", "q75", "q95"] as const) {
        const hit = t.filter((s) => sameY(s.y, b[key]));
        expect(hit, `${title}: ${key}`).toHaveLength(1);
        expect(hit[0]!.x).toEqual(PERIODS);
        // Estimates are named as such (the median, the 50 % and the 90 % band).
        if (key !== "q05" && key !== "q25") expect(hit[0]!.name).toMatch(/from the runs/);
      }
      // Exactly two traces are exact, and they are the exact band, dashed.
      const exact = t.filter((s) => /exact/i.test(s.name ?? ""));
      expect(exact, `${title}: exact traces`).toHaveLength(2);
      expect(exact.map((s) => JSON.stringify(s.y)).sort()).toEqual(
        [JSON.stringify(b.exact_lower_90), JSON.stringify(b.exact_upper_90)].sort(),
      );
      for (const s of exact) {
        expect(s.line?.dash).toBe("dash");
        expect(s.x).toEqual(PERIODS);
      }
      // The five sample paths, as sent.
      for (const p of samplePaths(k)) {
        expect(
          t.filter((s) => sameY(s.y, p)),
          `${title}: sample path`,
        ).toHaveLength(1);
      }
    });
  });

  it("shows the checks table with the statistical test labelled as such", async () => {
    await ran();
    const row = screen.getByTestId("check-S-C1");
    expect(row).toHaveTextContent("Sample mean of x within its Gaussian bound");
    expect(row).toHaveTextContent("Statistical test");
    expect(row).toHaveTextContent("Pass");
    expect(screen.getByTestId("check-is_residual")).toHaveTextContent("Exact identity");
  });

  it("shows the illustrative note, the generator, the draw order and the NumPy version", async () => {
    await ran();
    expect(screen.getByTestId("illustrative-note")).toHaveTextContent(/not a forecast/);
    const page = norm(document.body.textContent);
    expect(page).toContain("PCG64(SeedSequence(seed))");
    expect(page).toContain("standard_normal((K, H, N))");
    expect(page).toContain("2.1.0");
  });

  it("offers a CSV download of the bands", async () => {
    await ran();
    expect(screen.getByRole("button", { name: /Download .*\(CSV\)/ })).toBeInTheDocument();
  });
});

describe("Nk3MonteCarloPanel: a reopened run (initial)", () => {
  const initial = {
    shocks: [
      { kind: "monetary", persistence: "0.35", sigma: "2.5" },
      { kind: "cost_push", persistence: "0.7", sigma: "0.4" },
    ],
    horizon: "17",
    n_paths: "350",
    seed: "424242",
  };

  it("fills every input from it and runs nothing", () => {
    const fn = mockApi();
    panel({ parameters: PARAMS, initial });
    expect(groups()).toHaveLength(2);
    expect(kind(1).value).toBe("monetary");
    expect(rho(1)).toHaveValue("0.35");
    expect(sigma(1)).toHaveValue("2.5");
    expect(kind(2).value).toBe("cost_push");
    expect(rho(2)).toHaveValue("0.7");
    expect(sigma(2)).toHaveValue("0.4");
    expect(H_FIELD()).toHaveValue("17");
    expect(N_FIELD()).toHaveValue("350");
    expect(SEED_FIELD()).toHaveValue("424242");
    expect(posts(fn)).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("sends the reopened inputs when run", async () => {
    const fn = mockApi();
    panel({ parameters: PARAMS, initial });
    await run();
    await finalTable();
    expect(bodyOf(fn)).toMatchObject({
      parameters: PARAMS,
      shocks: [
        { kind: "monetary", persistence: 0.35, sigma: 2.5 },
        { kind: "cost_push", persistence: 0.7, sigma: 0.4 },
      ],
      horizon: 17,
      n_paths: 350,
      seed: 424242,
    });
  });
});

describe("Nk3MonteCarloPanel: results that no longer match the inputs are marked", () => {
  const initial = {
    shocks: [{ kind: "demand", persistence: "0.8", sigma: "1" }],
    horizon: "3",
    n_paths: "500",
    seed: "777",
  };

  it("shows no note right after a run, and one after the form's parameters change", async () => {
    mockApi();
    const { rerender } = panel({ parameters: PARAMS, initial });
    await run();
    await screen.findByText("Output gap x");
    expect(screen.queryByTestId("mc-stale")).toBeNull();
    rerender(<Nk3MonteCarloPanel parameters={{ ...PARAMS, kappa: 0.5 }} initial={initial} />);
    expect(screen.getByTestId("mc-stale")).toBeTruthy();
  });

  it("shows the note after the seed is edited, and drops it when the seed is typed back", async () => {
    mockApi();
    panel({ parameters: PARAMS, initial });
    await run();
    await screen.findByText("Output gap x");
    await type(SEED_FIELD(), "778");
    expect(screen.getByTestId("mc-stale")).toBeTruthy();
    await type(SEED_FIELD(), "777");
    expect(screen.queryByTestId("mc-stale")).toBeNull();
  });
});
