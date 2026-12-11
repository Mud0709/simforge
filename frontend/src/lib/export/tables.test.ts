import type {
  AdAsResponse,
  AngleSweepResponse,
  CorrelationResponse,
  DiscsResponse,
  GasResponse,
  ImpulseResponse,
  IntegratorStudyResponse,
  LineResponse,
  MonteCarloResponse,
  MultiplierResponse,
  Nk3Response,
  OlsResponse,
  SeriesResponse,
  ForecastResponse,
  ProfileResponse,
  ProjectileResponse,
  QuadraticAngleSweepResponse,
  QuadraticDragResponse,
  SchoolsResponse,
  SensitivityResponse,
  SolowResponse,
} from "@/lib/api/client";
import { toCsv } from "./csv";
import { exportTables } from "./tables";

// Small hand-made responses: only the fields the export reads. The units maps are copied by
// hand from the backend's UNITS dictionaries. Expected headers and rows are written out by
// hand, never produced by the code under test.

/** The header line and the first data line of a table's CSV. */
function headAndFirstRow(csv: string): [string, string] {
  const lines = csv.split("\r\n");
  return [lines[0]!, lines[1]!];
}

const metadata = { run_id: "0123abcd-0000-0000-0000-000000000000" };

describe("exportTables", () => {
  it("projectile: the trajectory and the energy budget, against time", () => {
    const response = {
      model: { id: "physics.projectile" },
      metadata,
      units: { t: "s", x: "m", y: "m", speed: "m/s", energy: "J" },
      series: {
        t: [0, 0.5],
        x_analytical: [0, 6.5],
        y_analytical: [0, 5.75],
        x_numerical: [0, 6.500000000000001],
        y_numerical: [0, 5.749999999999999],
        speed_numerical: [20, 17.25],
        kinetic_energy: [200, 148.78],
        potential_energy: [0, 56.4],
        drag_work: [0, -5.18],
      },
    } as unknown as ProjectileResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["trajectory", "energy"]);
    expect(headAndFirstRow(toCsv(tables[0]!))).toEqual([
      "t [s],x_analytical [m],y_analytical [m],x_numerical [m],y_numerical [m],speed_numerical [m/s]",
      "0,0,0,0,0,20",
    ]);
    expect(toCsv(tables[0]!).split("\r\n")[2]).toBe(
      "0.5,6.5,5.75,6.500000000000001,5.749999999999999,17.25",
    );
    expect(headAndFirstRow(toCsv(tables[1]!))).toEqual([
      "t [s],kinetic_energy [J],potential_energy [J],drag_work [J]",
      "0,200,0,0",
    ]);
    // A number cell is never prefixed, even when negative.
    expect(toCsv(tables[1]!).split("\r\n")[2]).toBe("0.5,148.78,56.4,-5.18");
  });

  it("quadratic drag: trajectory (with the drag-free one), speed and energy budget", () => {
    // Units copied by hand from UNITS in backend/.../projectile/quadratic_model.py.
    const response = {
      model: { id: "physics.projectile.quadratic_drag" },
      metadata,
      units: { t: "s", x: "m", y: "m", speed: "m/s", energy: "J" },
      series: {
        t: [0, 1.2],
        x: [0, 15.25],
        y: [0, 8.125],
        speed: [20, 12.5],
        kinetic_energy: [200, 78.125],
        potential_energy: [0, 79.68],
        drag_work: [0, 42.195],
        // The drag-free flight lasts longer: its own grid, with as many points (n_samples).
        vacuum_t: [0, 2.88],
        vacuum_x: [0, 40.79],
        vacuum_y: [0, 0],
      },
    } as unknown as QuadraticDragResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["trajectory", "speed", "energy"]);
    expect(tables.map((t) => t.label)).toEqual(["trajectory", "speed", "energy budget"]);
    const traj = toCsv(tables[0]!).split("\r\n");
    expect(traj.slice(0, 2)).toEqual([
      "t [s],x [m],y [m],vacuum_t [s],vacuum_x [m],vacuum_y [m]",
      "0,0,0,0,0,0",
    ]);
    // Each row pairs the i-th sample of both flights, at different times.
    expect(traj[2]).toBe("1.2,15.25,8.125,2.88,40.79,0");
    expect(headAndFirstRow(toCsv(tables[1]!))).toEqual(["t [s],speed [m/s]", "0,20"]);
    expect(headAndFirstRow(toCsv(tables[2]!))).toEqual([
      "t [s],kinetic_energy [J],potential_energy [J],drag_work [J]",
      "0,200,0,0",
    ]);
    expect(toCsv(tables[2]!).split("\r\n")[2]).toBe("1.2,78.125,79.68,42.195");
  });

  it("angle sweep: range, flight time and height against launch angle", () => {
    const response = {
      model: { id: "physics.projectile.angle_sweep" },
      metadata,
      units: { angle: "deg", range: "m", flight_time: "s", max_height: "m" },
      angles_deg: [0, 45, 90],
      ranges: [0, 12.5, 0],
      flight_times: [0, 2.16, 2.5],
      max_heights: [0, 5.4, 9],
    } as unknown as AngleSweepResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["range_vs_angle"]);
    expect(headAndFirstRow(toCsv(tables[0]!))).toEqual([
      "angle [deg],range [m],flight_time [s],max_height [m]",
      "0,0,0,0",
    ]);
  });

  it("quadratic angle sweep: range, flight time, height and the drag-free range against angle", () => {
    const response = {
      model: { id: "physics.projectile.quadratic_angle_sweep" },
      metadata,
      // Copied by hand from UNITS in backend/.../quadratic_angle_sweep.py.
      units: {
        angle: "deg",
        range: "m",
        flight_time: "s",
        max_height: "m",
        vacuum_range: "m",
        best_angle_uncertainty: "deg",
      },
      angles_deg: [0, 45, 90],
      ranges: [0, 31.25, 0],
      flight_times: [0, 2.7, 3.9],
      max_heights: [0, 9.1, 17.5],
      vacuum_ranges: [0, 40.79, 0],
    } as unknown as QuadraticAngleSweepResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["range_vs_angle"]);
    const lines = toCsv(tables[0]!).split("\r\n");
    expect(lines[0]).toBe("angle [deg],range [m],flight_time [s],max_height [m],vacuum_range [m]");
    expect(lines[1]).toBe("0,0,0,0,0");
    expect(lines[2]).toBe("45,31.25,2.7,9.1,40.79");
  });

  it("integrator study: every run of each method, and the plotted trajectories", () => {
    const run = (h: number, extra: Record<string, unknown> = {}) => ({
      h,
      n_steps: 10,
      kh: 0.05,
      stability: "stable",
      diverged: false,
      max_position_error: 0.012,
      max_velocity_error: 0.0006,
      final_position_error: 0.011,
      final_velocity_error: 0.0005,
      in_position_fit: false,
      in_velocity_fit: true,
      exclusion_reason: "pre-asymptotic",
      ...extra,
    });
    const response = {
      model: { id: "physics.projectile.integrators" },
      metadata,
      units: {
        h: "s",
        kh: "dimensionless",
        position_error: "m",
        velocity_error: "m/s",
        x: "m",
        y: "m",
      },
      exact_trajectory: { x: [0, 1, 2], y: [0, 0.8, 1.2] },
      results: [
        {
          method: "euler",
          runs: [run(0.25), run(0.125, { max_position_error: null, diverged: true })],
          trajectory: { h: 0.25, x: [0, 1.1], y: [0, 0.9] },
        },
        { method: "rk4", runs: [run(0.25)], trajectory: null },
      ],
    } as unknown as IntegratorStudyResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["runs_euler", "runs_rk4", "trajectories"]);
    expect(headAndFirstRow(toCsv(tables[0]!))).toEqual([
      "h [s],n_steps,kh [dimensionless],stability,diverged,max_position_error [m]," +
        "max_velocity_error [m/s],final_position_error [m],final_velocity_error [m/s]," +
        "in_position_fit,in_velocity_fit,exclusion_reason",
      "0.25,10,0.05,stable,false,0.012,0.0006,0.011,0.0005,false,true,pre-asymptotic",
    ]);
    // A diverged run has no error: an empty cell, not a zero.
    expect(toCsv(tables[0]!).split("\r\n")[2]).toBe(
      "0.125,10,0.05,stable,true,,0.0006,0.011,0.0005,false,true,pre-asymptotic",
    );
    // No shared x here: each trajectory is an (x, y) pair; shorter ones end in empty cells.
    const traj = toCsv(tables[2]!).split("\r\n");
    expect(traj.slice(0, 2)).toEqual([
      "exact_x [m],exact_y [m],euler_x (h = 0.25 s) [m],euler_y (h = 0.25 s) [m]",
      "0,0,0,0",
    ]);
    expect(traj[3]).toBe("2,1.2,,");
  });

  it("Solow: both paths, year by year, with the model's units", () => {
    const path = (k0: number) => ({
      capital: [k0, 3.8],
      output: [1.5, 1.52],
      consumption: [1.2, 1.21],
      investment: [0.3, 0.31],
      savings_rate: [0.2, 0.2],
      output_per_worker_index: [100, 102.5],
      output_per_worker_growth: [0.025],
    });
    const response = {
      model: { id: "economy.solow" },
      metadata,
      units: {
        years: "year",
        capital: "capital per effective worker (model units, A_0 = L_0 = 1)",
        output: "output per effective worker per year (model units)",
        consumption: "consumption per effective worker per year (model units)",
        investment: "investment per effective worker per year (model units)",
        savings_rate: "fraction of output",
        output_per_worker_index: "index, year 0 = 100",
        output_per_worker_growth: "fraction per year",
      },
      years: [0, 1],
      baseline: path(3.689),
      scenario: path(3.7),
    } as unknown as SolowResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["paths"]);
    const unitsOf = (p: string) =>
      `"${p}_capital [capital per effective worker (model units, A_0 = L_0 = 1)]",` +
      `${p}_output [output per effective worker per year (model units)],` +
      `${p}_consumption [consumption per effective worker per year (model units)],` +
      `${p}_investment [investment per effective worker per year (model units)],` +
      `${p}_savings_rate [fraction of output],` +
      `"${p}_output_per_worker_index [index, year 0 = 100]",` +
      `${p}_output_per_worker_growth [fraction per year]`;
    const lines = toCsv(tables[0]!).split("\r\n");
    expect(lines[0]).toBe(`year [year],${unitsOf("baseline")},${unitsOf("scenario")}`);
    expect(lines[1]).toBe("0,3.689,1.5,1.2,0.3,0.2,100,0.025,3.7,1.5,1.2,0.3,0.2,100,0.025");
    // Growth to the next year is one shorter than the years: its last cell is empty.
    expect(lines[2]).toBe("1,3.8,1.52,1.21,0.31,0.2,102.5,,3.8,1.52,1.21,0.31,0.2,102.5,");
  });

  it("dataset profile: per-column statistics only, with the user's column names guarded", () => {
    const base = {
      inferred_type: "numeric",
      overridden: false,
      missing_count: 1,
      missing_percent: 25,
      invalid_count: 0,
      invalid_percent: 0,
      valid_count: 3,
      numeric: null,
      categorical: null,
      date: null,
    };
    const response = {
      model: { id: "quant.dataset_profile" },
      metadata,
      columns: [
        {
          ...base,
          index: 0,
          name: "=SUM(A1)",
          type: "numeric",
          numeric: {
            count: 3,
            mean: -3.2,
            std: null,
            min: -5,
            q1: -4,
            median: -3,
            q3: -2.5,
            max: -2,
          },
        },
        {
          ...base,
          index: 1,
          name: "city",
          type: "categorical",
          inferred_type: "categorical",
          categorical: { count: 3, unique: 2, other_count: 0, top: [{ value: "Paris", count: 2 }] },
        },
      ],
      preview: { columns: ["=SUM(A1)", "city"], rows: [["1", "Paris"]], truncated_cells: 0 },
    } as unknown as ProfileResponse;

    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual(["column_statistics"]);
    const csv = toCsv(tables[0]!);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "index,name,type,inferred_type,overridden,missing_count,missing_percent,invalid_count," +
        "invalid_percent,valid_count,numeric_count,mean,std,min,q1,median,q3,max," +
        "categorical_count,categorical_unique,categorical_other_count," +
        "date_count,date_unique,date_min,date_max,date_span_days",
    );
    expect(lines[1]).toBe(
      "0,'=SUM(A1),numeric,numeric,false,1,25,0,0,3,3,-3.2,,-5,-4,-3,-2.5,-2,,,,,,,,",
    );
    expect(lines[2]).toBe("1,city,categorical,categorical,false,1,25,0,0,3,,,,,,,,,3,2,0,,,,,");
    // Never the file's rows: no preview cell and no category value appears.
    expect(csv).not.toContain("Paris");
  });

  it("gives no tables for a model it does not know", () => {
    const response = { model: { id: "physics.unknown" }, metadata } as unknown as SolowResponse;
    expect(exportTables(response)).toEqual([]);
  });
});

describe("exportTables: oscillator (roadmap 2.3, D15)", () => {
  // Units copied by hand from UNITS in backend/src/simforge/physics/oscillator/model.py:59-
  // (the resonance frequency column takes the unit of "drive_angular_frequency").
  const units = {
    t: "s",
    x: "m",
    v: "m/s",
    energy: "J",
    drive_angular_frequency: "rad/s",
    amplitude: "m",
    phase_lag: "rad",
  };
  const make = (envelope: number[] | null, resonance: boolean) =>
    ({
      model: { id: "physics.oscillator" },
      metadata,
      units,
      series: {
        t: [0, 0.5],
        x: [0.1, 0.0625],
        v: [0, -0.25],
        x_exact: [0.1, 0.0626],
        v_exact: [0, -0.2501],
        envelope,
        kinetic_energy: [0, 0.03125],
        potential_energy: [0.125, 0.0488],
        damping_work: [0, 0.01],
        drive_work: [0, 0.5],
      },
      resonance: resonance
        ? {
            angular_frequency: [0, 5, 15],
            amplitude: [0.004, 0.8, 0.0042],
            phase_lag: [0, 1.57, 3.1],
          }
        : null,
    }) as unknown as Parameters<typeof exportTables>[0];

  it("an undriven run: the time series only, the envelope column when it exists", () => {
    const tables = exportTables(make([0.1, 0.09], false));
    expect(tables.map((t) => t.name)).toEqual(["time_series"]);
    expect(tables[0]!.label).toBe("time series");
    const lines = toCsv(tables[0]!).split("\r\n");
    expect(lines[0]).toBe(
      "t [s],x [m],v [m/s],x_exact [m],v_exact [m/s],envelope [m],kinetic_energy [J]," +
        "potential_energy [J],damping_work [J],drive_work [J]",
    );
    expect(lines[1]).toBe("0,0.1,0,0.1,0,0.1,0,0.125,0,0");
    expect(lines[2]).toBe("0.5,0.0625,-0.25,0.0626,-0.2501,0.09,0.03125,0.0488,0.01,0.5");
  });

  it("no envelope column when the backend sends null (undamped or overdamped)", () => {
    const [table] = exportTables(make(null, false));
    expect(toCsv(table!).split("\r\n")[0]).toBe(
      "t [s],x [m],v [m/s],x_exact [m],v_exact [m/s],kinetic_energy [J]," +
        "potential_energy [J],damping_work [J],drive_work [J]",
    );
  });

  it("a driven run adds the resonance curve table", () => {
    const tables = exportTables(make(null, true));
    expect(tables.map((t) => t.name)).toEqual(["time_series", "resonance"]);
    expect(tables[1]!.label).toBe("resonance curve");
    const lines = toCsv(tables[1]!).split("\r\n");
    expect(lines.slice(0, 3)).toEqual([
      "angular_frequency [rad/s],amplitude [m],phase_lag [rad]",
      "0,0.004,0",
      "5,0.8,1.57",
    ]);
  });
});

describe("exportTables: multiplier (roadmap 3.1, slice 4)", () => {
  // Units copied by hand from UNITS in backend/src/simforge/economy/multiplier/model.py:35-54.
  // The period column takes the unit of "start_period" (the map has no "periods" key); the two
  // deviation columns take the units of "output" and "budget_balance".
  const units = {
    start_period: "period",
    output: "model units per period",
    consumption: "model units per period",
    investment: "model units per period",
    government_spending: "model units per period",
    net_exports: "model units per period",
    tax_revenue: "model units per period",
    budget_balance: "model units per period (positive = surplus)",
  };
  const path = (y: number[], balance: number[]) => ({
    output: y,
    consumption: [480, 485],
    investment: [150, 150],
    government_spending: [200, 210],
    net_exports: [-87, -88],
    tax_revenue: [174, 176],
    budget_balance: balance,
  });
  const make = (rounds: number[]) =>
    ({
      model: { id: "economy.multiplier" },
      metadata,
      units,
      periods: [0, 1],
      baseline: path([870, 870], [-26, -26]),
      scenario: path([870, 880], [-26, -34]),
      deviation: [0, 10],
      budget_deviation: [0, -8],
      rounds,
    }) as unknown as MultiplierResponse;

  it("paths: both scenarios period by period, then the deviations, with `name [unit]` headers", () => {
    const tables = exportTables(make([10, 5.4]));
    expect(tables.map((t) => t.name)).toEqual(["paths", "rounds"]);
    expect(tables[0]!.label).toBe("baseline and scenario paths");
    const cols = (p: string) =>
      [
        `${p}_output [model units per period]`,
        `${p}_consumption [model units per period]`,
        `${p}_investment [model units per period]`,
        `${p}_government_spending [model units per period]`,
        `${p}_net_exports [model units per period]`,
        `${p}_tax_revenue [model units per period]`,
        `${p}_budget_balance [model units per period (positive = surplus)]`,
      ].join(",");
    const lines = toCsv(tables[0]!).split("\r\n");
    expect(lines[0]).toBe(
      `period [period],${cols("baseline")},${cols("scenario")},` +
        "deviation [model units per period]," +
        "budget_deviation [model units per period (positive = surplus)]",
    );
    expect(lines[1]).toBe("0,870,480,150,200,-87,174,-26,870,480,150,200,-87,174,-26,0,0");
    expect(lines[2]).toBe("1,870,485,150,210,-88,176,-26,880,485,150,210,-88,176,-34,10,-8");
  });

  it("rounds: one row per round of spending", () => {
    const [, rounds] = exportTables(make([10, 5.4]));
    expect(rounds!.name).toBe("rounds");
    expect(rounds!.label).toBe("rounds of spending");
    expect(toCsv(rounds!).split("\r\n").slice(0, 3)).toEqual([
      "round,amount [model units per period]",
      "0,10",
      "1,5.4",
    ]);
  });

  it("has no rounds table when there is no shock (rounds is empty)", () => {
    expect(exportTables(make([])).map((t) => t.name)).toEqual(["paths"]);
  });
});

describe("exportTables: AD-AS (roadmap 3.2, slice 4)", () => {
  // Units written by hand (the names are the keys of UNITS in
  // backend/src/simforge/economy/ad_as/model.py:33-45; the texts are shortened). The period
  // column takes the unit of "start_period" (the map has no "periods" key), as the multiplier's.
  // The API does not send the baseline (identically 0, plan D9), so no baseline columns exist.
  const units = {
    start_period: "period",
    output_gap: "log points",
    price: "log points",
    inflation: "log points per period",
    ad_position: "log points",
    sras_position: "log points",
  };
  // Hand-made rows: only the column order, names, units and number formatting are under test.
  const make = () =>
    ({
      model: { id: "economy.ad_as" },
      metadata,
      units,
      periods: [0, 1, 2],
      output_gap: [0, 0, 3.5],
      price: [0, 0, 1.75],
      inflation: [0, 0, 1.75],
      ad_position: [0, 0, 5],
      sras_position: [0, 0, 0],
    }) as unknown as AdAsResponse;

  it("one paths table: period, then x, p, pi and the two curve positions, `name [unit]` headers", () => {
    const tables = exportTables(make());
    expect(tables.map((t) => t.name)).toEqual(["paths"]);
    expect(tables[0]!.label).toBe("AD-AS paths");
    expect(toCsv(tables[0]!).split("\r\n").slice(0, 4)).toEqual([
      "period [period],output_gap [log points],price [log points]," +
        "inflation [log points per period],ad_position [log points],sras_position [log points]",
      "0,0,0,0,0,0",
      "1,0,0,0,0,0",
      "2,3.5,1.75,1.75,5,0",
    ]);
  });
});

describe("exportTables: NK model (roadmap 3.3, slice 4)", () => {
  // Units written by hand (the keys of UNITS in backend/src/simforge/economy/nk3/model.py; the
  // texts are shortened). The period column takes the unit of "start_period", as AD-AS's. The
  // API does not send the zero baselines (plan D7), so no baseline columns exist, and the
  // summary (eigenvalues, steady states) is not a series, so it is not in the table.
  const units = {
    start_period: "period",
    output_gap: "log points",
    inflation_gap: "percentage points per period",
    rate_gap: "percentage points per period",
    unemployment_gap: "percentage points",
  };
  // Hand-made rows: only the column order, names, units and number formatting are under test.
  const make = () =>
    ({
      model: { id: "economy.nk3" },
      metadata,
      units,
      periods: [0, 1, 2],
      output_gap: [0, 0, 1],
      inflation_gap: [0, 0, 0.5],
      rate_gap: [0, 0, 0.75],
      unemployment_gap: [0, 0, -0.5],
    }) as unknown as Nk3Response;

  it("one paths table: period, then x, inflation, rate and unemployment gaps, `name [unit]` headers", () => {
    const tables = exportTables(make());
    expect(tables.map((t) => t.name)).toEqual(["paths"]);
    expect(tables[0]!.label).toBe("NK paths");
    expect(toCsv(tables[0]!).split("\r\n").slice(0, 4)).toEqual([
      "period [period],output_gap [log points]," +
        "inflation_gap [percentage points per period],rate_gap [percentage points per period]," +
        "unemployment_gap [percentage points]",
      "0,0,0,0,0",
      "1,0,0,0,0",
      "2,1,0.5,0.75,-0.5",
    ]);
  });
});

describe("exportTables: NK impulse responses (roadmap 3.4, slice 3)", () => {
  // Units written by hand (the keys of UNITS in backend/src/simforge/economy/nk3_irf/model.py:
  // the nk3 series units plus "lag"; the texts are shortened). The first column is the lag
  // (periods after the shock starts), not a calendar period; the zero baseline is not sent by the
  // API, and the summary (peaks, half-lives, sacrifice ratio) is not a series, so neither is in
  // the table. Hand-made rows: only the column order, names, units and number formatting are
  // under test.
  const units = {
    lag: "periods after the shock starts",
    output_gap: "log points",
    inflation_gap: "percentage points per period",
    rate_gap: "percentage points per period",
    unemployment_gap: "percentage points",
  };
  const make = () =>
    ({
      model: { id: "economy.nk3.impulse_responses" },
      metadata,
      units,
      lags: [0, 1, 2],
      output_gap: [1, -0.25, 0.0625],
      inflation_gap: [0.5, 0.375, 0],
      rate_gap: [0.75, 0.125, -0.5],
      unemployment_gap: [-0.5, 0.125, -0.03125],
    }) as unknown as ImpulseResponse;

  it("one paths table: lag, then x, inflation, rate and unemployment gaps, `name [unit]` headers", () => {
    const tables = exportTables(make());
    expect(tables.map((t) => t.name)).toEqual(["paths"]);
    expect(tables[0]!.label).toBe("impulse responses");
    expect(toCsv(tables[0]!).split("\r\n")).toEqual([
      "lag [periods after the shock starts],output_gap [log points]," +
        "inflation_gap [percentage points per period],rate_gap [percentage points per period]," +
        "unemployment_gap [percentage points]",
      "0,1,0.5,0.75,-0.5",
      "1,-0.25,0.375,0.125,0.125",
      "2,0.0625,0,-0.5,-0.03125",
      "",
    ]);
  });
});

describe("exportTables: NK schools of thought (roadmap 3.5, slice 3)", () => {
  // One paths table: the lag, then for each of the three sets (in the response's order) its four
  // gap series as `<set id>.<gap> [unit]`, so 1 + 3 * 4 = 13 columns. Units written by hand (the
  // 3.4 units map, shortened); hand-made rows, so only column order, names, units, the number
  // formatting and that no set is dropped or merged are under test.
  const units = {
    lag: "periods after the shock starts",
    output_gap: "log points",
    inflation_gap: "percentage points per period",
    rate_gap: "percentage points per period",
    unemployment_gap: "percentage points",
  };
  const ids = ["keynesian", "monetarist", "new_classical"] as const;
  // Every cell differs, so a swapped or repeated set would show: set i, gap g, lag j -> 100 i + 10 g + j / 4.
  const gaps = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
  const cell = (i: number, g: number, j: number) => 100 * i + 10 * g + j / 4;
  const make = () =>
    ({
      model: { id: "economy.nk3.schools" },
      metadata,
      units,
      lags: [0, 1, 2],
      schools: ids.map((id, i) => ({
        id,
        ...Object.fromEntries(gaps.map((g, k) => [g, [0, 1, 2].map((j) => cell(i, k, j))])),
      })),
    }) as unknown as SchoolsResponse;

  it("one paths table: the lag, then four gaps per set in historical order, prefixed by the set id", () => {
    const tables = exportTables(make());
    expect(tables.map((t) => t.name)).toEqual(["paths"]);
    expect(tables[0]!.columns).toHaveLength(13);
    const header = toCsv(tables[0]!).split("\r\n")[0]!;
    const unitOf = (g: (typeof gaps)[number]) => units[g];
    expect(header).toBe(
      [
        "lag [periods after the shock starts]",
        ...ids.flatMap((id) => gaps.map((g) => `${id}.${g} [${unitOf(g)}]`)),
      ].join(","),
    );
  });

  it("one row per lag, each set's values in its own columns", () => {
    const lines = toCsv(exportTables(make())[0]!).split("\r\n");
    expect(lines).toHaveLength(1 + 3 + 1); // header, three lags, trailing newline
    for (const j of [0, 1, 2]) {
      const expected = [j, ...ids.flatMap((_, i) => gaps.map((__, k) => cell(i, k, j)))].join(",");
      expect(lines[1 + j]).toBe(expected);
    }
    expect(lines[4]).toBe("");
  });
});

describe("exportTables: NK Monte Carlo (roadmap 3.6, slice 3)", () => {
  // One "bands" table: the period, then for each of the four gaps (in this order) the eleven
  // per-period columns `<gap>.<field>`: the Monte Carlo estimates (mean, sd, five quantiles), the
  // exact sd and the exact 90 % band, and the pointwise coverage. Hand-made rows with a different
  // value in every cell, so a swapped, repeated or dropped column shows; units written by hand.
  const units = {
    period: "periods after the start",
    output_gap: "log points",
    inflation_gap: "percentage points per period",
    rate_gap: "percentage points per period",
    unemployment_gap: "percentage points",
  };
  const gaps = ["output_gap", "inflation_gap", "rate_gap", "unemployment_gap"] as const;
  const fields = [
    "mean",
    "sd",
    "q05",
    "q25",
    "q50",
    "q75",
    "q95",
    "exact_sd",
    "exact_lower_90",
    "exact_upper_90",
    "coverage_90",
  ] as const;
  // gap g, field f, period row j -> 1000 g + 100 f + j / 4 (exact in a double, distinct per cell).
  const cell = (g: number, f: number, j: number) => 1000 * g + 100 * f + j / 4;
  const make = () =>
    ({
      model: { id: "economy.nk3.monte_carlo" },
      metadata,
      units,
      n_paths: 500,
      seed: 777,
      periods: [1, 2, 3],
      series: Object.fromEntries(
        gaps.map((g, gi) => [
          g,
          Object.fromEntries(fields.map((f, fi) => [f, [0, 1, 2].map((j) => cell(gi, fi, j))])),
        ]),
      ),
    }) as unknown as MonteCarloResponse;

  const unitOf = (g: (typeof gaps)[number], f: (typeof fields)[number]) =>
    f === "coverage_90" ? "" : ` [${units[g]}]`;

  it("one table holding the period, every estimate and the exact band and sd of all four gaps", () => {
    const tables = exportTables(make());
    expect(tables).toHaveLength(1);
    const headers = toCsv(tables[0]!).split("\r\n")[0]!.split(",");
    // The period first, with its unit; each other header is `<gap>.<field>` (+ ` [unit]`).
    expect(headers[0]).toBe("period [periods after the start]");
    for (const g of gaps) {
      for (const f of fields) {
        expect(headers, `${g}.${f}`).toContain(`${g}.${f}${unitOf(g, f)}`);
      }
    }
    expect(headers).toHaveLength(1 + 4 * 11);
    expect(new Set(headers).size).toBe(headers.length);
    // The table's label says it is an estimate, with N and the seed.
    expect(tables[0]!.label).toMatch(/500/);
    expect(tables[0]!.label).toMatch(/777/);
  });

  it("one row per period, each column holding its own series and field", () => {
    const csv = toCsv(exportTables(make())[0]!);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(1 + 3 + 1); // header, three periods, trailing newline
    const headers = lines[0]!.split(",");
    for (const j of [0, 1, 2]) {
      const row = lines[1 + j]!.split(",");
      expect(row[0]).toBe(String(j + 1));
      gaps.forEach((g, gi) =>
        fields.forEach((f, fi) => {
          const at = headers.indexOf(`${g}.${f}${unitOf(g, f)}`);
          expect(row[at], `${g}.${f} period ${j + 1}`).toBe(String(cell(gi, fi, j)));
        }),
      );
    }
    expect(lines[4]).toBe("");
  });
});

describe("exportTables: NK sensitivity (roadmap 3.7, slice 3)", () => {
  // Two tables: the tornado (display order, one row per parameter) and the sweep. Hand-made rows
  // with a different binary fraction in every cell, so a swapped or dropped column shows; headers
  // and lines are written out by hand. A null outcome is an empty cell; the note column is the
  // row's note, else the low reason, else the high reason, else empty.
  const UNSTABLE = "unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"; // has a comma: quoted in CSV
  const trow = (parameter: string, over: Record<string, unknown>) => ({
    parameter,
    rank: 1,
    base_parameter_value: 1,
    low_parameter_value: 0.75,
    high_parameter_value: 1.25,
    low: 1,
    high: 2,
    swing: 1,
    tied: false,
    note: null,
    low_reason: null,
    high_reason: null,
    ...over,
  });
  const make = (exact: (number | null)[] | null) =>
    ({
      model: { id: "economy.nk3.sensitivity" },
      metadata,
      outcome: "asymptotic_half_life",
      outcome_label: "Asymptotic half-life",
      outcome_unit: "periods",
      delta: 0.25,
      sweep_parameter: "kappa",
      lower: 0.5,
      upper: 2.5,
      tornado: [
        trow("phi_x", {
          rank: 1,
          base_parameter_value: 0.15,
          low_parameter_value: 0.1125,
          high_parameter_value: 0.1875,
          low: null,
          high: 4.75,
          swing: null,
          low_reason: UNSTABLE,
          high_reason: "HIGH",
          note: "NOTE wins",
        }),
        trow("kappa", {
          rank: 2,
          tied: true,
          base_parameter_value: 0.45,
          low_parameter_value: 0.3375,
          high_parameter_value: 0.5625,
          low: 5.25,
          high: 3.75,
          swing: 1.5,
        }),
        trow("phi_pi", {
          rank: 3,
          tied: true,
          base_parameter_value: 0.65,
          low_parameter_value: 0.4875,
          high_parameter_value: 0.8125,
          low: 3,
          high: 4.5,
          swing: 1.5,
          high_reason: "only the high reason",
        }),
        trow("a", {
          rank: 4,
          base_parameter_value: 4.5,
          low_parameter_value: 3.375,
          high_parameter_value: 5,
          low: 4,
          high: null,
          swing: null,
          low_reason: "only the low reason",
          high_reason: "high reason loses",
        }),
        trow("beta", {
          rank: 5,
          base_parameter_value: 2.2,
          low_parameter_value: 1.65,
          high_parameter_value: 2.75,
          low: 4.5,
          high: 4.5,
          swing: 0,
        }),
      ],
      sweep: {
        values: [0.5, 1, 1.5, 2, 2.5],
        outcome: [5.5, 2.25, 3.5, null, null],
        reasons: [null, null, null, UNSTABLE, UNSTABLE],
        exact,
      },
    }) as unknown as SensitivityResponse;

  const lines = (t: Parameters<typeof toCsv>[0]) => toCsv(t).split("\r\n");

  it("two tables, the tornado and the sweep, labelled with δ and the range", () => {
    const tables = exportTables(make([5.5625, 2.1875, 3.4375, null, null]));
    expect(tables.map((t) => t.name)).toEqual(["tornado", "sweep"]);
    expect(tables[0]!.label).toBe(
      "Tornado of Asymptotic half-life: each parameter at (1 ± 0.25) × base",
    );
    expect(tables[1]!.label).toBe("Sweep of kappa from 0.5 to 2.5");
  });

  it("the tornado: one row per parameter in the sent order, null cells empty, the note falling back to the reasons", () => {
    const l = lines(exportTables(make(null))[0]!);
    expect(l[0]).toBe(
      "parameter,rank,base_parameter_value,low_parameter_value,high_parameter_value," +
        "low asymptotic_half_life (periods),high asymptotic_half_life (periods),swing,tied,note",
    );
    expect(l.slice(1)).toEqual([
      // low and swing null: empty cells; the note is the row's own note, not either reason.
      "phi_x,1,0.15,0.1125,0.1875,,4.75,,no,NOTE wins",
      "kappa,2,0.45,0.3375,0.5625,5.25,3.75,1.5,yes,",
      "phi_pi,3,0.65,0.4875,0.8125,3,4.5,1.5,yes,only the high reason",
      // high and swing null: the low reason wins over the high one.
      "a,4,4.5,3.375,5,4,,,no,only the low reason",
      "beta,5,2.2,1.65,2.75,4.5,4.5,0,no,",
      "", // the trailing line break
    ]);
  });

  it("the sweep with a closed form: the exact column sits between the computed one and the reason, gaps are empty", () => {
    const l = lines(exportTables(make([5.5625, 2.1875, 3.4375, 7, null]))[1]!);
    expect(l[0]).toBe(
      "kappa,computed asymptotic_half_life (periods),exact asymptotic_half_life (periods),reason",
    );
    // The closed form's own null is an empty cell; the unstable points' reasons contain a comma,
    // so they are quoted (RFC 4180).
    expect(l.slice(1)).toEqual([
      "0.5,5.5,5.5625,",
      "1,2.25,2.1875,",
      "1.5,3.5,3.4375,",
      '2,,7,"unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"',
      '2.5,,,"unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"',
      "",
    ]);
  });

  it("the sweep without a closed form has no exact column at all", () => {
    const l = lines(exportTables(make(null))[1]!);
    expect(l[0]).toBe("kappa,computed asymptotic_half_life (periods),reason");
    expect(l[0]).not.toMatch(/exact/);
    expect(l[1]).toBe("0.5,5.5,");
    expect(l[4]).toBe('2,,"unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"');
  });
});

describe("exportTables: collisions on a line (roadmap 4.1, slice 3)", () => {
  // The inelastic pair of docs/plans/ROADMAP_4_1_PLAN.md R1, worked by hand: m1 = 2, v1 = 3,
  // m2 = 1, v2 = -1, e = 0.5, gap 3 m, so t = 3/4 s, v' = (1, 3), impulse on block 1 =
  // 2 (1 - 3) = -4 N s, dKE = -1/2 (2/3)(1 - 0.25)(16) = -4 J, total momentum 5 kg m/s.
  // Positions: block 1 at 3t until 0.75 (2.25) and then 2.25 + 1 (t - 0.75) (5.5 at t = 4);
  // block 2 at 4 - t (3.25) and then 3.25 + 3 (t - 0.75) (13 at t = 4). The units map is copied
  // by hand from UNITS in backend/src/simforge/physics/collisions/model.py.
  const UNITS = {
    mass: "kg",
    width: "m",
    position: "m",
    velocity: "m/s",
    time: "s",
    impulse: "N s",
    momentum: "kg m/s",
    energy: "J",
  };
  const make = (units: Record<string, string> = UNITS) =>
    ({
      model: { id: "physics.collisions.line" },
      metadata,
      units,
      blocks: [{}, {}],
      events_total: 1,
      events: [
        {
          t: 0.75,
          kind: "pair",
          i: 0,
          impulse: -4,
          dke: -4,
          v_after: [1, 3],
          momentum: 5,
          simultaneous: false,
        },
      ],
      samples: {
        t: [0, 0.75, 4],
        x: [
          [0, 2.25, 5.5],
          [4, 3.25, 13],
        ],
        v: [
          [3, 1, 1],
          [-1, 3, 3],
        ],
      },
    }) as unknown as LineResponse;
  const lines = (csv: string) => csv.split("\r\n");

  it("two tables: the events, then the exact samples", () => {
    expect(exportTables(make()).map((t) => t.name)).toEqual(["events", "samples"]);
  });

  it("the events table: one row per event, a velocity column per block, units from the map", () => {
    const l = lines(toCsv(exportTables(make())[0]!));
    expect(l[0]).toBe(
      "t [s],kind,block,impulse [N s],dKE [J],v1_after [m/s],v2_after [m/s]," +
        "momentum [kg m/s],simultaneous",
    );
    // Block is the 1-based number of the left block; numbers keep their sign, a boolean is a word.
    expect(l[1]).toBe("0.75,pair,1,-4,-4,1,3,5,no");
    expect(l.slice(2)).toEqual([""]);
  });

  it("the samples table: t, then a position column and a velocity column per block", () => {
    const l = lines(toCsv(exportTables(make())[1]!));
    expect(l[0]).toBe("t [s],x1 [m],x2 [m],v1 [m/s],v2 [m/s]");
    expect(l.slice(1)).toEqual(["0,0,4,3,-1", "0.75,2.25,3.25,1,3", "4,5.5,13,1,3", ""]);
  });

  it("takes the unit of each column from the response's units map, not from a fixed list", () => {
    const l = lines(
      toCsv(exportTables(make({ ...UNITS, energy: "kJ", position: "km" }))[0]!),
    ).concat(lines(toCsv(exportTables(make({ ...UNITS, energy: "kJ", position: "km" }))[1]!)));
    expect(l[0]).toContain("dKE [kJ]");
    expect(l.find((x) => x.startsWith("t [s],x1"))).toBe("t [s],x1 [km],x2 [km],v1 [m/s],v2 [m/s]");
  });

  it("has a column per block: three blocks give three velocities after, positions and velocities", () => {
    const r = make() as unknown as {
      blocks: object[];
      events: { v_after: number[] }[];
      samples: { x: number[][]; v: number[][] };
    };
    r.blocks = [{}, {}, {}];
    r.events[0]!.v_after = [1, 3, 3];
    r.samples.x.push([8, 8, 8]);
    r.samples.v.push([0, 0, 0]);
    const [events, samples] = exportTables(r as unknown as LineResponse);
    expect(lines(toCsv(events!))[0]!.split(",")).toHaveLength(10); // t, kind, block, impulse, dKE, 3 v, p, flag
    expect(lines(toCsv(samples!))[0]).toBe("t [s],x1 [m],x2 [m],x3 [m],v1 [m/s],v2 [m/s],v3 [m/s]");
    expect(lines(toCsv(samples!))[1]).toBe("0,0,4,8,3,-1,0");
  });
});

describe("exportTables: discs in a box (roadmap 4.2, slice 3)", () => {
  // Two discs of mass 1 and radius 0.5 in a box 5 m wide (the height does not matter here), on
  // the line y = 2, worked by hand. Disc 1 starts at x = 1 with v = 2, disc 2 at x = 3 at rest:
  // the centres are 1 m apart (sigma = 0.5 + 0.5) when 3 - (1 + 2t) = 1, so t = 0.5 s. Equal
  // masses, e = 1, head on: the velocities are exchanged, v' = (0, 2), impulse on disc 1 =
  // 1 (0 - 2) = -2 N s along x, dKE = 0, total momentum (2, 0) kg m/s. Disc 2 then travels from
  // x = 3 at 2 m/s and its right edge meets the wall x = 5 when its centre is at 4.5, that is at
  // t = 0.5 + (4.5 - 3) / 2 = 1.25 s: e_w = 1 reverses v2 to -2, so the impulse on disc 2 is
  // 1 (-2 - 2) = -4 N s, dKE = 0 and P = (0 + (-2), 0) = (-2, 0). The units map is copied by hand
  // from UNITS in backend/src/simforge/physics/collisions/discs_model.py.
  const UNITS = {
    mass: "kg",
    radius: "m",
    position: "m",
    velocity: "m/s",
    time: "s",
    impulse: "N s",
    momentum: "kg m/s",
    angular_momentum: "kg m²/s",
    energy: "J",
  };
  const make = (units: Record<string, string> = UNITS) =>
    ({
      model: { id: "physics.collisions.discs" },
      metadata,
      units,
      discs: [{}, {}],
      events_total: 2,
      events: [
        {
          t: 0.5,
          kind: "pair",
          i: 0,
          j: 1,
          impulse: [-2, 0],
          dke: 0,
          v_after: [
            [0, 0],
            [2, 0],
          ],
          momentum: [2, 0],
          simultaneous: false,
        },
        {
          t: 1.25,
          kind: "right",
          i: 1,
          j: null,
          impulse: [-4, 0],
          dke: 0,
          v_after: [
            [0, 0],
            [-2, 0],
          ],
          momentum: [-2, 0],
          simultaneous: false,
        },
      ],
      samples: {
        t: [0, 0.5, 1.25],
        x: [
          [1, 2, 2],
          [3, 3, 4.5],
        ],
        y: [
          [2, 2, 2],
          [2, 2, 2],
        ],
        vx: [
          [2, 0, 0],
          [0, 2, -2],
        ],
        vy: [
          [0, 0, 0],
          [0, 0, 0],
        ],
      },
    }) as unknown as DiscsResponse;
  const lines = (csv: string) => csv.split("\r\n");

  it("two tables: the events, then the exact samples", () => {
    expect(exportTables(make()).map((t) => t.name)).toEqual(["events", "samples"]);
  });

  it("the events table: a row per event, a vector in two columns, units from the map", () => {
    const l = lines(toCsv(exportTables(make())[0]!));
    expect(l[0]).toBe(
      "t [s],kind,disc_i,disc_j,impulse_x [N s],impulse_y [N s],dKE [J],vx1_after [m/s]," +
        "vy1_after [m/s],vx2_after [m/s],vy2_after [m/s],px [kg m/s],py [kg m/s],simultaneous",
    );
    // Discs are numbered from 1; a wall event has no second disc (an empty cell); a boolean is a word.
    expect(l[1]).toBe("0.5,pair,1,2,-2,0,0,0,0,2,0,2,0,no");
    expect(l[2]).toBe("1.25,right,2,,-4,0,0,0,0,-2,0,-2,0,no");
    expect(l.slice(3)).toEqual([""]);
  });

  it("writes 'yes' for an event at the same instant as the one before", () => {
    const r = make();
    r.events[1]!.simultaneous = true;
    expect(lines(toCsv(exportTables(r)[0]!))[2]!.endsWith(",yes")).toBe(true);
  });

  it("the samples table: t, then x and y per disc, then vx and vy per disc", () => {
    const l = lines(toCsv(exportTables(make())[1]!));
    expect(l[0]).toBe("t [s],x1 [m],y1 [m],x2 [m],y2 [m],vx1 [m/s],vy1 [m/s],vx2 [m/s],vy2 [m/s]");
    expect(l.slice(1)).toEqual([
      "0,1,2,3,2,2,0,0,0",
      "0.5,2,2,3,2,0,0,2,0",
      "1.25,2,2,4.5,2,0,0,-2,0",
      "",
    ]);
  });

  it("takes the unit of each column from the response's units map, not from a fixed list", () => {
    const units = { ...UNITS, energy: "kJ", position: "km" };
    const [events, samples] = exportTables(make(units));
    expect(lines(toCsv(events!))[0]).toContain("dKE [kJ]");
    expect(lines(toCsv(samples!))[0]).toContain("x1 [km],y1 [km]");
  });

  it("has a column per disc: three discs give three pairs of velocity columns", () => {
    const r = make();
    r.discs.push({} as DiscsResponse["discs"][number]);
    r.events[0]!.v_after.push([0, 0]);
    r.events[1]!.v_after.push([0, 0]);
    r.samples.x.push([8, 8, 8]);
    r.samples.y.push([1, 1, 1]);
    r.samples.vx.push([0, 0, 0]);
    r.samples.vy.push([0, 0, 0]);
    const [events, samples] = exportTables(r);
    // t, kind, disc_i, disc_j, 2 impulse, dKE, 6 velocities after, 2 momentum, flag
    expect(lines(toCsv(events!))[0]!.split(",")).toHaveLength(4 + 2 + 1 + 6 + 2 + 1);
    expect(lines(toCsv(samples!))[0]!.split(",")).toHaveLength(1 + 6 + 6);
    expect(lines(toCsv(samples!))[1]).toBe("0,1,2,3,2,8,1,2,0,0,0,0,0");
  });
});

describe("exportTables: the hard-disc gas (roadmap 4.5)", () => {
  // A hand-made response: two species, three blocks, 2-bin histograms. The units map is typed by
  // hand from the response's names (time s, energy J, temperature K, speed m/s, z unitless).
  const UNITS = { time: "s", energy: "J", temperature: "K", speed: "m/s", eta: "", z: "" };
  const make = (over: Record<string, unknown> = {}) =>
    ({
      model: { id: "physics.kinetic.gas" },
      metadata,
      units: UNITS,
      n: 4,
      eta: 0.25,
      events: 100,
      pair_events: 60,
      simultaneous_events: 0,
      equilibrated: true,
      t_equilibrated: 2,
      t_end: 10,
      ke0: 8,
      ke_end: 8,
      temperature_measured: 300,
      pair_collisions_per_disc: 30,
      z: 1.5,
      z_se: 0.25,
      z_virial: 1.4,
      z_henderson: 1.6,
      species_results: [
        { speed_samples: 5, temperature: 301, ks_statistic: 0.5, ks_pvalue: 0.75 },
        { speed_samples: 6, temperature: 299, ks_statistic: 0.25, ks_pvalue: 0.5 },
      ],
      blocks: {
        t_start: [2, 4.67, 7.33],
        t_end: [4.67, 7.33, 10],
        z: [1.25, 1.5, 1.75],
        temperature: [
          [300, 301, 302],
          [298, 299, 300],
        ],
      },
      histograms: [
        { edges: [0, 10, 20], counts: [3, 7], finite_n: [3.5, 6.5], maxwell_boltzmann: [4, 6] },
        { edges: [0, 5, 15], counts: [2, 8], finite_n: [2.5, 7.5], maxwell_boltzmann: [3, 7] },
      ],
      ...over,
    }) as unknown as GasResponse;
  const lines = (csv: string) => csv.split("\r\n");

  it("tables: summary, blocks, then one histogram per species", () => {
    expect(exportTables(make()).map((t) => t.name)).toEqual([
      "summary",
      "blocks",
      "speeds_species1",
      "speeds_species2",
    ]);
  });

  it("the summary is quantity, value, unit rows including each species' temperature and test", () => {
    const l = lines(toCsv(exportTables(make())[0]!));
    expect(l[0]).toBe("quantity,value,unit");
    expect(l).toContain("discs,4,");
    expect(l).toContain("z,1.5,");
    expect(l).toContain("z_standard_error,0.25,");
    expect(l).toContain("z_virial,1.4,");
    expect(l).toContain("z_henderson,1.6,");
    expect(l).toContain("t_end,10,s");
    expect(l).toContain("ke0,8,J");
    expect(l).toContain("species1_temperature,301,K");
    expect(l).toContain("species2_temperature,299,K");
    expect(l).toContain("species1_ks_pvalue,0.75,");
    expect(l).toContain("species2_speed_samples,6,");
  });

  it("the blocks table has the temperature of species k from blocks.temperature[k]", () => {
    const l = lines(toCsv(exportTables(make())[1]!));
    expect(l[0]).toBe("t_start [s],t_end [s],z,temperature_species1 [K],temperature_species2 [K]");
    expect(l[1]).toBe("2,4.67,1.25,300,298");
    expect(l[3]).toBe("7.33,10,1.75,302,300");
  });

  it("a histogram table gives each bin's low and high edge (edges[i], edges[i+1])", () => {
    const l = lines(toCsv(exportTables(make())[3]!));
    expect(l[0]).toBe(
      "speed_low [m/s],speed_high [m/s],count,expected_finite_n,expected_maxwell_boltzmann",
    );
    expect(l[1]).toBe("0,5,2,2.5,3");
    expect(l[2]).toBe("5,15,8,7.5,7");
  });

  it("not equilibrated: the statistics are empty cells, and there is no blocks or histogram table", () => {
    const r = make({
      equilibrated: false,
      t_equilibrated: null,
      z: null,
      z_se: null,
      species_results: [
        { speed_samples: 0, temperature: null, ks_statistic: null, ks_pvalue: null },
        { speed_samples: 0, temperature: null, ks_statistic: null, ks_pvalue: null },
      ],
      blocks: { t_start: [], t_end: [], z: [], temperature: [[], []] },
      histograms: [],
    });
    const tables = exportTables(r);
    expect(tables.map((t) => t.name)).toEqual(["summary"]);
    const l = lines(toCsv(tables[0]!));
    expect(l).toContain("equilibrated,false,");
    expect(l).toContain("z,,");
    expect(l).toContain("species1_temperature,,K");
  });
});
describe("exportTables: long-run orbit integrators (roadmap 4.4, slice 3)", () => {
  /*
   * Contract assumed (see the report): orbitIntegratorTables returns a table whose `name`
   * contains "node_summar" (one row per run, in the response's order: methods outer, steps per
   * orbit inner) with columns named method, steps_per_orbit, orbits_completed, stop_reason,
   * max_position_error, max_abs_energy_error, max_abs_angular_momentum_error and max_lrl_error;
   * a unit, if any, is added to the header by the shared writer, so columns are found by their
   * name's start. The values are copied, never recomputed. The fixture is hand-made.
   */
  const run = (
    method: string,
    n: number,
    o: { stop?: string | null; done: number; pos: number; en: number; lm: number; lrl: number },
  ) => ({
    method,
    steps_per_orbit: n,
    h: 1e6 / n,
    n_steps: 3 * n,
    n_completed: o.done * n,
    stop_reason: o.stop ?? null,
    orbits_completed: o.done,
    max_position_error: o.pos,
    max_abs_energy_error: o.en,
    max_abs_angular_momentum_error: o.lm,
    max_lrl_error: o.lrl,
    orbit_ends: {
      orbit: [0, 1],
      t: [0, 1e6],
      position_error: [0, o.pos],
      along_track_error: [0, o.pos],
      radial_error: [0, 0],
      phase_error: [0, 0.5],
      energy_error: [0, o.en],
      angular_momentum_error: [0, o.lm],
      lrl_error: [0, o.lrl],
    },
    energy_envelope: { t_start: [0], t_end: [1e6], lo: [0], hi: [o.en] },
    last_orbit_path: { x: [1, 2], y: [0, 1] },
    growth: [],
  });
  const response = {
    model: { id: "physics.orbits.integrators" },
    metadata,
    units: { position_error: "m" },
    methods: ["euler", "rk4"],
    steps_per_orbit: [50, 200],
    orbits: 3,
    runs: [
      run("euler", 50, { done: 3, pos: 4e9, en: 0.5, lm: 0.25, lrl: 0.75 }),
      run("euler", 200, { done: 3, pos: 1e9, en: 0.125, lm: 0.0625, lrl: 0.5 }),
      run("rk4", 50, { stop: "escape", done: 1, pos: 2e5, en: 1e-6, lm: 1e-9, lrl: 1e-7 }),
      run("rk4", 200, { done: 3, pos: 3e3, en: 2e-9, lm: 3e-12, lrl: 4e-10 }),
    ],
  } as unknown as Parameters<typeof exportTables>[0];

  const nodeSummary = () => {
    const t = exportTables(response).find((x) => /node_summar/.test(x.name));
    expect(t, "a table named node_summar...").toBeDefined();
    return t!;
  };
  const column = (name: string) => {
    const c = nodeSummary().columns.find((x) => x.name.startsWith(name));
    expect(c, `column ${name}`).toBeDefined();
    return c!.values;
  };

  it("has a node-summary table with one row per (method, steps per orbit) run", () => {
    expect(column("method")).toEqual(["euler", "euler", "rk4", "rk4"]);
    expect(column("steps_per_orbit")).toEqual([50, 200, 50, 200]);
    expect(nodeSummary().label.length).toBeGreaterThan(0);
    // Every column has the same length: four runs.
    for (const c of nodeSummary().columns) expect(c.values).toHaveLength(4);
  });

  it("copies the stop reason (empty for a run that finished), the orbits reached and the maxima", () => {
    expect(column("stop_reason")).toEqual([null, null, "escape", null]);
    expect(column("orbits_completed")).toEqual([3, 3, 1, 3]);
    expect(column("max_position_error")).toEqual([4e9, 1e9, 2e5, 3e3]);
    expect(column("max_abs_energy_error")).toEqual([0.5, 0.125, 1e-6, 2e-9]);
    expect(column("max_abs_angular_momentum_error")).toEqual([0.25, 0.0625, 1e-9, 3e-12]);
    expect(column("max_lrl_error")).toEqual([0.75, 0.5, 1e-7, 4e-10]);
  });

  it("writes it as CSV: a header line, then four data lines", () => {
    const lines = toCsv(nodeSummary()).split("\r\n");
    expect(lines).toHaveLength(6); // header + 4 rows + the empty piece after the last CRLF
    expect(lines[1]).toMatch(/^euler,50,/);
    expect(lines[3]).toMatch(/^rk4,50,.*escape/);
  });
});

describe("exportTables: correlation (roadmap 5.3)", () => {
  // One pair, written by hand: a p-value below the 1e-300 floor must stay distinguishable from
  // an undefined one (p_value null in both), so the bound and the labels are exported.
  const est = (p_value: number | null, p_below: number | null, p_label: string) => ({
    value: 0.5,
    interval_low: 0.1,
    interval_high: 0.8,
    p_value,
    p_below,
    p_label,
    notes: [],
  });
  const response = {
    model: { id: "quant.stats.correlation" },
    metadata,
    columns: [{ name: "a" }, { name: "b" }],
    pairs: [
      {
        a: 0,
        b: 1,
        n: 9,
        pearson: est(null, 1e-300, "exact_if_bivariate_normal"),
        spearman: est(0.25, null, "exact_permutation"),
      },
    ],
  } as unknown as CorrelationResponse;

  it("exports the p-value bound and both labels", () => {
    const [table] = exportTables(response);
    expect(headAndFirstRow(toCsv(table!))).toEqual([
      "column_a,column_b,n,pearson_r,pearson_low,pearson_high,pearson_p,pearson_p_below," +
        "pearson_p_label,spearman_r_s,spearman_low,spearman_high,spearman_p,spearman_p_below," +
        "spearman_p_label",
      "a,b,9,0.5,0.1,0.8,,1e-300,exact_if_bivariate_normal,0.5,0.1,0.8,0.25,,exact_permutation",
    ]);
  });
});

describe("exportTables: least squares (roadmap 5.4)", () => {
  // Written by hand: the hand regression's slope (x = 1..5, y = 2, 4, 5, 4, 5) with one HC3
  // column; the robust columns follow the response's robust list, and bounds stay exported.
  const response = {
    model: { id: "quant.stats.ols" },
    metadata,
    robust: ["HC3"],
    coefficients: [
      {
        name: "x",
        estimate: 0.6,
        se: 0.282843,
        interval_low: -0.300137,
        interval_high: 1.500137,
        p_value: null,
        p_below: 1e-300,
        robust: [
          { type: "HC3", se: 0.35, interval_low: -0.51, interval_high: 1.71, p_value: 0.19 },
        ],
      },
    ],
    fit: {
      n_used: 5,
      n_dropped: 0,
      p: 2,
      df: 3,
      r2: 0.6,
      r2_kind: "centred",
      adj_r2: 0.466667,
      f: 4.5,
      f_p: 0.124,
      s: 0.894427,
      kappa: 8.5,
    },
    durbin_watson: null,
    tests: [{ id: "jarque_bera", statistic: 0.4, p_value: 0.82 }],
    cooks: [{ row: 4, distance: 0.6, leverage: 0.2 }],
  } as unknown as OlsResponse;

  it("exports the coefficients with the bound and the robust columns", () => {
    const [table] = exportTables(response);
    expect(headAndFirstRow(toCsv(table!))).toEqual([
      "term,estimate,se,low,high,p,p_below,HC3_se,HC3_low,HC3_high,HC3_p,HC3_p_below",
      "x,0.6,0.282843,-0.300137,1.500137,,1e-300,0.35,-0.51,1.71,0.19,",
    ]);
  });
});

describe("exportTables: time series (roadmap 5.5)", () => {
  // Written by hand: a 3-point plot with a null rolling SD and no decomposition; the ACF table
  // repeats the white-noise band on every lag; the KPSS bound is exported as text.
  const response = {
    model: { id: "quant.series.analyse" },
    metadata,
    transform: "difference",
    summary: { n: 3, mean: 0.5, sd: 1.5 },
    plot: {
      positions: [0, 1, 2],
      source_rows: [2, 3, 4],
      dates: null,
      values: [3, 2, 5],
      transformed: [2, -1, 3],
      rolling_sd: [null, 2.12132, 2.828427],
      trend: null,
      seasonal: null,
      remainder: null,
    },
    autocorrelation: {
      acf: [0.1, -0.2],
      pacf: [0.1, null],
      white_noise_band: 0.8,
      bartlett_band: [0.8, 0.81],
    },
    ljung_box: { h: 1, statistic: 0.08, df: 1, p_value: 0.77 },
    stationarity: {
      deterministic: "c",
      adf: { statistic: -3.9, p_value: 0.002, lags: 0 },
      kpss: { statistic: 0.1, p_value: null, p_bound: "above", bandwidth: 2 },
      reading: "stationary",
    },
  } as unknown as SeriesResponse;

  it("exports the plotted series, the autocorrelations and the tests", () => {
    const [series, acf, tests] = exportTables(response);
    expect(toCsv(series!).trim().split(/\r?\n/)).toEqual([
      "position,source_row,value,difference,rolling_sd",
      "0,2,3,2,",
      "1,3,2,-1,2.12132",
      "2,4,5,3,2.828427",
    ]);
    expect(toCsv(acf!).trim().split(/\r?\n/)).toEqual([
      "lag,acf,pacf,bartlett_band,white_noise_band",
      "1,0.1,0.1,0.8,0.8",
      "2,-0.2,,0.81,0.8",
    ]);
    expect(toCsv(tests!)).toContain("kpss_p_bound,above");
    expect(toCsv(tests!)).toContain("reading,stationary");
  });
});

describe("exportTables: forecasting (roadmap 5.6)", () => {
  // Written by hand: one method with a null (overflowed) upper end, two origins, an AR(1).
  const response = {
    model: { id: "quant.series.forecast" },
    metadata,
    resolved: { horizon: 2 },
    plot: { positions: [0, 1], source_rows: [2, 3], dates: null, values: [3, 5] },
    forecasts: [
      {
        method: "naive",
        point: [5, 5],
        point_label: "mean",
        intervals: [
          { level: 0.8, lower: [4, 3.5], upper: [6, 6.5] },
          { level: 0.95, lower: [3, 2], upper: [7, null] },
        ],
      },
    ],
    evaluation: {
      scores: [
        {
          method: "naive",
          mae: 1,
          rmse: 1.2,
          mase: 0.9,
          step_mae: [0.5, 1.5],
          forecasts: 2,
          failed: 0,
          mase_dropped: 0,
          worse_than_benchmark: null,
        },
      ],
    },
    ar: { coefficients: [{ name: "intercept", estimate: 1.5, se: 0.5 }] },
  } as unknown as ForecastResponse;

  it("exports the history, the forecasts with both intervals, the accuracy and the AR", () => {
    const tables = exportTables(response);
    expect(tables.map((t) => t.name)).toEqual([
      "history",
      "forecasts",
      "accuracy",
      "step_mae",
      "ar",
    ]);
    expect(toCsv(tables[1]!).trim().split(/\r?\n/)).toEqual([
      "step,naive_point_mean,naive_lower_80,naive_upper_80,naive_lower_95,naive_upper_95",
      "1,5,4,6,3,7",
      "2,5,3.5,6.5,2,",
    ]);
    expect(toCsv(tables[3]!).trim().split(/\r?\n/)).toEqual(["step,naive_mae", "1,0.5", "2,1.5"]);
    expect(toCsv(tables[4]!)).toContain("term,estimate,se_conditional_asymptotic");
  });
});
