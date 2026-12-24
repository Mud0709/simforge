/**
 * Hand-made responses of the four pages built on SettingsLab. Every number is worked out by hand
 * or invented for the shape, never copied from a run.
 */
const metadata = {
  run_id: "0123abcd-0000-0000-0000-000000000000",
  created_at: "2026-01-01T00:00:00Z",
  input_hash: "c".repeat(64),
  simforge_version: "0.1.0",
  python_version: "3.12",
  numpy_version: "2",
  scipy_version: "1",
  platform: "test",
  elapsed_ms: 1,
  experiment_saved: true,
};
const shared = (id: string) => ({
  model: { id, version: "1.0.0", name: id, description: "" },
  assumptions: [{ id: "a", statement: "Nothing rubs." }],
  checks: [
    {
      id: "energy",
      label: "Energy kept",
      value: 1e-12,
      threshold: 1e-9,
      passed: true,
      kind: "numerical_diagnostic",
      note: "",
    },
  ],
  metadata,
});

/** l = g gives ω₀ = 1, so the small-swing time is 2π = 6.283 s. From 90° the ratio is 1.1803. */
export const PENDULUM = {
  ...shared("physics.pendulum"),
  theta0_deg: 90,
  length: 9.81,
  g: 9.81,
  mass: 2,
  units: { angle: "°", length: "m", time: "s", speed: "m/s", energy: "J", force: "N" },
  pendulum: {
    omega0: 1,
    period: 7.4163,
    small_angle_period: 6.2832,
    period_ratio: 1.1803,
    max_speed: 13.873,
    max_height: 9.81,
    energy: 192.4722,
    rod_force_bottom: 58.86,
    rod_force_release: 0,
  },
  curves: {
    t: [0, 1.85, 3.71],
    theta: [90, 0, -90],
    theta_numerical: [90, 0, -90],
    theta_small: [90, -25, -76],
    speed: [0, -13.87, 0],
    kinetic: [0, 192.47, 0],
    potential: [192.47, 0, 192.47],
  },
  period_curve: { theta0_deg: [1, 90, 179], period: [6.283, 7.4163, 24.5] },
};

/** Radius 1 mm and speed 1000 m/s: one circle is 2π µs. A positive charge, B out: clockwise. */
export const CHARGED = {
  ...shared("physics.charged_particle"),
  charge: 1,
  mass: 1,
  speed: 1000,
  field: 0.5,
  units: { speed: "m/s", position: "m", time: "s", force: "N" },
  motion: {
    radius: 1e-3,
    period: 6.283e-6,
    frequency: 1.5915e5,
    force: 8e-17,
    acceleration: 1e9,
    kinetic_energy: 8.3e-22,
    direction: "clockwise",
    mass_error: 5.6e-12,
  },
  curves: {
    t: [0, 1.571e-6, 3.142e-6],
    x: [0, 1e-3, 2e-3],
    y: [0, 1e-3, 0],
    vx: [0, 1000, 0],
    vy: [1000, 0, -1000],
    x_exact: [0, 1e-3, 2e-3],
    y_exact: [0, 1e-3, 0],
    x_fast: [0, 2e-3, 4e-3],
    y_fast: [0, 2e-3, 0],
  },
  speed_curve: { speed: [0, 2000], radius: [0, 2e-3], period: [6.283e-6, 6.283e-6] },
};

/** Four moments of a quarter-loop each, on an eight one au across the middle. */
export const EIGHT = {
  ...shared("physics.three_body.figure_eight"),
  star_mass: 1,
  size: 1,
  nudge: 0,
  mass_ratio: 1,
  loops: 1,
  units: { time: "years", distance: "au", speed: "km/s", energy: "|E|", turn: "°", misfit: "%" },
  motion: {
    period: 1.0068,
    followed: 1.0068,
    loops_followed: 1,
    ending: "completed",
    loops_on_the_eight: 1,
    kept_the_eight: true,
    turned: 0,
    closest: 0.75,
    top_speed: 38,
  },
  curves: {
    t: [0, 0.2517, 0.5034, 0.7551, 1.0068],
    x1: [1, 0, -1, 0, 1],
    y1: [-0.25, 0, 0.25, 0, -0.25],
    x2: [-1, 0.5, 1, -0.5, -1],
    y2: [0.25, 0.3, -0.25, -0.3, 0.25],
    x3: [0, -0.5, 0, 0.5, 0],
    y3: [0, -0.3, 0, 0.3, 0],
    closest: [1.03, 0.58, 1.03, 0.58, 1.03],
    kinetic: [1, 1.2, 1, 1.2, 1],
    potential: [-2, -2.2, -2, -2.2, -2],
    eight_x: [1, 0, -1, 0, 1],
    eight_y: [-0.25, 0, 0.25, 0, -0.25],
    loop: [1],
    turn: [0],
    misfit: [0],
  },
};

/** Two equal blocks swap speeds: block, wall, block, so 3 collisions and the big one leaves. */
export const PI = {
  ...shared("physics.collisions.pi"),
  digits: 1,
  speed: 1,
  units: { position: "m", speed: "m/s", time: "s", count: "collisions" },
  mass_ratio: 1,
  small_width: 0.3,
  big_width: 0.7,
  collisions: 3,
  wall_collisions: 1,
  block_collisions: 2,
  formula: 3,
  pi_digits: "3",
  last_collision: 2.4,
  closest: 0.7,
  v_small_end: 0,
  v_big_end: 1,
  frames: {
    t: [0, 0.7, 1.7, 2.7],
    x_small: [1, 1, 0, 0.7],
    x_big: [2, 1.3, 1.3, 1.3],
    v_small: [0, -1, 1, 0],
    v_big: [-1, 0, 0, 1],
    count: [0, 1, 2, 3],
  },
  circle: { small: [0, -1, 1, 0], big: [-1, 0, 0, 1], every: 1 },
};

const flight = (air: string, method: string, range: number, best: number) => ({
  air,
  method,
  drag_rate: 0,
  range,
  flight_time: 2,
  max_height: 10,
  impact_speed: 20,
  best_angle_deg: best,
  best_range: range + 1,
  t: [0, 1, 2],
  x: [0, range / 2, range],
  y: [0, 10, 0],
  speed: [20, 14, 20],
  range_by_angle: [0, range, 0],
});

export const DRAG = {
  ...shared("physics.projectile.drag_comparison"),
  initial_speed: 20,
  launch_angle_deg: 45,
  launch_height: 0,
  drag_share: 1,
  gravity: 10,
  units: { distance: "m", time: "s", speed: "m/s", angle: "°", drag: "× weight" },
  flights: [
    flight("none", "exact formula", 40, 45),
    flight("linear", "exact formula", 20, 36),
    flight("quadratic", "numerical solution", 25, 41),
  ],
  angles: [0, 45, 90],
  force_curve: { speed: [0, 20], linear: [0, 1], quadratic: [0, 1] },
};
