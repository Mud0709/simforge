import type { ResponseOf } from "@/lib/api/models";
import type { Answers } from "./types";
import { count, list, num, percent } from "./words";

type Sweep = ResponseOf[
  "physics.projectile.angle_sweep" | "physics.projectile.quadratic_angle_sweep"];
type Study = ResponseOf["physics.projectile.integrators"];
type Swings = ResponseOf["physics.oscillator.integrators"];
type Orbits = ResponseOf["physics.orbits.integrators"];

export const physicsMotion: Answers = {
  "physics.projectile.quadratic_drag": airStory,
  "physics.projectile.angle_sweep": (r) => angleStory(r, r.parameters.drag_coefficient! > 0),
  "physics.projectile.quadratic_angle_sweep": (r) => angleStory(r, r.parameters.drag_constant! > 0),
  "physics.projectile.integrators": stepStory,
  "physics.oscillator.integrators": energyStory,
  "physics.orbits.integrators": orbitStory,
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A small fraction as a percentage, without a string of zeros. */
const small = (f: number) => (f < 1e-4 ? "less than 0.01%" : percent(f));
/** The same after "within". */
const within = (f: number) => (f < 1e-4 ? "0.01%" : percent(f));

function airStory(r: ResponseOf["physics.projectile.quadratic_drag"]): string | null {
  const { launch_angle_deg: angle, launch_height: height, drag_constant: drag } = r.parameters;
  const [air, none] = [r.numerical, r.vacuum];
  if (angle === 90) {
    const [top, free] = [num(air.max_height), num(none.max_height)];
    if (drag === 0)
      return `Air didn't slow this throw, because the drag constant is 0. The ball went straight up to ${top} m and came straight back down.`;
    return top === free
      ? `Air barely changed this throw. The ball went straight up to about ${top} m, almost as high as it would with no air.`
      : `Air made this throw lower, not shorter, because the ball went straight up and came straight down. It reached ${top} m instead of ${free} m.`;
  }
  const [far, free] = [num(air.range), num(none.range)];
  if (drag === 0)
    return `Air didn't shorten this throw, because the drag constant is 0. The ball landed ${far} m away. Raise the drag constant to see what air takes off.`;
  const lost = 1 - air.range / none.range;
  if (!(lost > -1e-6)) return null;
  if (lost < 0.005 || far === free)
    return `Air barely shortened this throw: it landed ${far} m away, almost as far as with no air. The drag was too weak to slow the ball much before it landed.`;
  const by = lost >= 0.995 ? "by more than 99%" : `by ${percent(lost)}`;
  return (
    `Air shortened this throw ${by}: it landed ${far} m away instead of ${free} m. ` +
    "At twice the speed the air pushes back four times as hard" +
    // From a height a slow throw can lose the larger share, because it still falls fast.
    (height === 0 ? ", so fast throws lose the most." : ".")
  );
}

const degrees = (a: number) => `${a < 1 ? num(a, 2) : num(Number(a.toFixed(1)))}°`;

function angleStory(r: Sweep, air: boolean): string | null {
  // With more than one peak the search may have found the wrong one.
  if (r.checks.some((c) => c.id === "interior_peaks" && c.passed === false)) return null;
  const [best, free] = [r.best_angle_deg, r.vacuum_best_angle_deg];
  const height = r.parameters.launch_height!;
  const far = `${num(r.best_range)} m`;
  if (best < 0.05) {
    const first = `Throwing it almost level goes furthest here, about ${far}.`;
    if (free < 0.05)
      return `${first} The throw is so slow for this height that the ball falls for about the same time at any angle, so all its speed should go forwards.`;
    return `${first} With no air the best angle would be ${degrees(free)}, reaching ${num(r.vacuum_best_range)} m.`;
  }
  const [angle, other] = [degrees(best), degrees(free)];
  const first = `About ${angle} throws furthest here, reaching ${far}.`;
  if (!air)
    return height === 0 || angle === "45°"
      ? `${first} A flatter throw lands too soon, and a steeper one doesn't move forwards fast enough.`
      : `${first} From the ground it would be 45°. Starting ${num(height)} m up gives the ball extra time to fall, so more of its speed can go forwards.`;
  if (angle === other && far === `${num(r.vacuum_best_range)} m`)
    return `${first} It's the same with no air, because this drag is too weak to matter.`;
  if (angle === other)
    return `${first} The best angle is about the same with no air, where the ball would reach ${num(r.vacuum_best_range)} m.`;
  const compare = `With no air it would be ${other}, reaching ${num(r.vacuum_best_range)} m.`;
  return best < free
    ? `${first} ${compare} Air keeps slowing the ball, so extra time in the air adds less distance and a flatter throw wins.`
    : `${first} ${compare} A steeper throw gives the ball longer before it is falling fast, when the air soon stops it moving forwards.`;
}

const STEPPERS: Record<Study["methods"][number], string> = {
  euler: "Euler",
  rk4: "RK4",
  verlet: "Verlet",
};

function stepStory(r: Study): string | null {
  const name = (m: Study["results"][number]) => STEPPERS[m.method];
  /** The error's fall when the step halves, from the measured order. */
  const fall = (m: Study["results"][number]) => num(2 ** m.position_fit!.order, 2);
  const fitted = r.results
    .filter((m) => m.position_fit)
    .sort((a, b) => b.position_fit!.order - a.position_fit!.order);
  const hidden = r.results.filter(
    (m) => !m.position_fit && m.runs.at(-1)?.exclusion_reason?.includes("round-off"),
  );
  const [top, ...rest] = fitted;
  const rounding =
    hidden.length > 0
      ? `${list(hidden.map((m) => `${name(m)}'s`))} error gets so small that the computer's rounding hides it, so it has no measured rate here.`
      : "";
  if (!top) {
    const wild = r.results.some((m) =>
      m.runs.some((x) => x.diverged || x.stability === "unstable"),
    );
    return (
      "This run can't say how much a smaller step helps. " +
      (rounding ||
        (wild
          ? "Some of the steps were so long that the errors grew out of control. Add shorter steps and run it again."
          : `It needs at least ${r.fit_rule.min_points} short enough steps to measure that. Add shorter steps and run it again.`))
    );
  }
  if (rest.length === 0)
    return `A smaller step helps: halving it makes ${name(top)}'s error about ${fall(top)} times smaller. ${rounding}`.trim();
  const others = list(rest.map((m) => `${name(m)}'s about ${fall(m)} times smaller`));
  const why =
    top.method === "rk4" && rest.some((m) => m.method === "euler")
      ? "Euler picks its direction once per step, but RK4 checks it four times."
      : rounding;
  return `A smaller step helps ${name(top)} the most: halving it makes ${name(top)}'s error about ${fall(top)} times smaller. It makes ${others}. ${why}`.trim();
}

const METHODS: Record<Swings["methods"][number], string> = {
  euler: "Euler",
  rk4: "RK4",
  symplectic_euler: "symplectic Euler",
  velocity_verlet: "velocity Verlet",
};

/** Energy after the run over energy at the start, in words. */
function grown(ratio: number | null): string {
  if (ratio === null || ratio > 1000) return "more than 1000 times its starting energy";
  return ratio >= 2 ? `${num(ratio, 2)} times its starting energy` : `${small(ratio - 1)} too much`;
}

function energyStory(r: Swings): string | null {
  const swings = count(r.periods, "swing");
  const steady = (m: string) => m === "symplectic_euler" || m === "velocity_verlet";
  // Proved for these two while w h < 2: the energy error stays inside a fixed band.
  const good = r.energy
    .filter(
      (e) => steady(e.method) && !e.diverged && e.theta < 2 && e.max_relative_energy_error <= 0.2,
    )
    .sort((a, b) => a.max_relative_energy_error - b.max_relative_energy_error);
  const rk4 = r.energy.find((e) => e.method === "rk4");
  const euler = r.energy.find((e) => e.method === "euler");
  const bad = r.energy.filter((e) => steady(e.method) && !good.includes(e));
  const lost = rk4 && rk4.final_energy_ratio !== null ? 1 - rk4.final_energy_ratio : null;
  const names = (es: Swings["energy"]) => list(es.map((e) => METHODS[e.method]));

  const out: string[] = [];
  if (good.length > 0) {
    out.push(
      `${capital(names(good))} kept the energy within ` +
        `${list([...new Set(good.map((e) => within(e.max_relative_energy_error)))])} of the right value for ${r.periods === 1 ? "the whole swing" : `all ${swings}`}, without drifting away.`,
    );
    if (rk4)
      out.push(
        lost !== null && Math.abs(lost) < good[0]!.max_relative_energy_error
          ? "RK4 was closer still, but it loses a little energy every swing and never gets it back."
          : rk4Alone(lost),
      );
  } else if (rk4 && lost !== null && Math.abs(lost) <= 0.05) {
    out.push(
      `RK4 kept the energy right to within ${within(Math.abs(lost))} over ${swings}, but it loses a little every swing and never gets it back.`,
    );
  } else {
    const perSwing = (2 * Math.PI) / r.energy[0]!.theta;
    out.push(
      `${capital(names(r.energy))} didn't keep the energy right` +
        (perSwing < 10 ? `, with only about ${num(perSwing, 2)} steps in each swing.` : "."),
    );
    if (rk4) out.push(rk4Alone(lost));
  }
  if (euler)
    out.push(
      `${r.energy.length === 1 ? "It" : "Euler"} adds energy at every step, and ended with ${grown(euler.diverged ? null : euler.final_energy_ratio)}.`,
    );
  if (bad.length > 0 && good.length + (rk4 ? 1 : 0) + (euler ? 1 : 0) > 0 && out.length < 3)
    out.push(`The steps were too long for ${names(bad)}.`);
  return out.join(" ");
}

function rk4Alone(lost: number | null): string {
  if (lost === null || lost < 0) return `RK4 ended with ${grown(lost === null ? null : 1 - lost)}.`;
  return lost > 0.995
    ? "RK4 lost almost all of its energy."
    : `RK4 lost ${small(lost)} and will keep losing it.`;
}

/** The furthest a run's last orbit strays from the exact ellipse, as a share of the distance. */
function stray(r: Orbits, path: { x: number[]; y: number[] }): number {
  const { mu, h } = r.orbit;
  const r0 = Math.hypot(r.x0, r.y0);
  // The eccentricity vector points at the closest approach.
  const ex = (r.vy0 * h) / mu - r.x0 / r0;
  const ey = (-r.vx0 * h) / mu - r.y0 / r0;
  return Math.max(
    ...path.x.map((x, i) => {
      const d = Math.hypot(x, path.y[i]!);
      const exact = (h * h) / mu / (1 + (ex * x + ey * path.y[i]!) / d);
      return Math.abs(d / exact - 1);
    }),
  );
}

function orbitStory(r: Orbits): string | null {
  const at = (steps: number) => {
    const runs = r.runs
      .filter((x) => x.steps_per_orbit === steps)
      .map((x) => ({
        ...x,
        off: x.stop_reason || !x.last_orbit_path.x.length ? Infinity : stray(r, x.last_orbit_path),
      }))
      .sort((a, b) => a.off - b.off);
    return { kept: runs.filter((x) => x.off <= 0.05), lost: runs.filter((x) => !(x.off <= 0.05)) };
  };
  const fine = Math.max(...r.steps_per_orbit);
  const coarse = Math.min(...r.steps_per_orbit);
  const { kept, lost } = at(fine);
  if (kept.length + lost.length === 0) return null;
  const planet = r.m2 < r.m1 / 100 ? "the planet" : "the second body";
  const names = (xs: { method: Orbits["methods"][number] }[]) =>
    list(xs.map((x) => METHODS[x.method]));
  const steps = `${fine.toLocaleString("en")} steps per orbit`;
  const euler = lost.find((x) => x.method === "euler");
  const outward =
    euler && (euler.stop_reason === "escape" || (euler.energy_envelope.hi.at(-1) ?? 0) > 0.05)
      ? `Euler let it drift outwards, because each step goes straight on while the real path bends.`
      : "";
  if (kept.length === 0)
    return (
      `${capital(names(lost))} didn't keep ${planet} in its orbit with ${steps}. ` +
      (lost.length === 1 && outward
        ? outward.replace("Euler let it drift", "It drifted")
        : "The steps were too long to follow the bend. Try more steps per orbit.")
    );
  const worst = kept.at(-1)!;
  const out = [
    `${capital(names(kept))} kept ${planet} in its orbit with ${steps}: on the last orbit ` +
      `${kept.length > 1 ? (kept.length === 2 ? "both were" : "all were") : "it was"} within ${within(worst.off)} of the true path.`,
  ];
  const others = lost.filter((x) => x !== euler || !outward);
  // These two keep the orbit's size but can turn its long axis round.
  const turned = others.every(
    (x) => /symplectic|verlet/.test(x.method) && !x.stop_reason && x.max_abs_energy_error < 0.1,
  );
  if (others.length > 0)
    out.push(
      turned
        ? `${capital(names(others))} kept its size but slowly turned the whole orbit round.`
        : `The steps were too long for ${names(others)}.`,
    );
  if (outward) out.push(outward);
  if (lost.length === 0 && coarse < fine) {
    const worse = at(coarse).lost;
    if (worse.length > 0) out.push(`With only ${coarse} steps, ${names(worse)} lost it.`);
  }
  return out.join(" ");
}
