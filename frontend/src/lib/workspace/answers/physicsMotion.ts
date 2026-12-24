import type { ResponseOf } from "@/lib/api/models";
import { flight, metres } from "@/lib/physics/air";
import { quantity } from "@/lib/physics/quantity";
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
  "physics.pendulum": pendulumStory,
  "physics.charged_particle": circleStory,
  "physics.three_body.figure_eight": eightStory,
  "physics.collisions.pi": piStory,
  "physics.projectile.drag_comparison": kindsOfAir,
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A small fraction as a percentage, without a string of zeros. */
const small = (f: number) => (f < 1e-4 ? "less than 0.01%" : percent(f));
/** The furthest something was off: "up to 1.6%". */
const upTo = (f: number) => (f < 1e-4 ? small(f) : `up to ${percent(f)}`);

/** One swing against what the small-swing formula says. */
function pendulumStory(r: ResponseOf["physics.pendulum"]): string {
  const { period, small_angle_period: small, period_ratio: ratio } = r.pendulum;
  const longer = percent(ratio - 1);
  const swing =
    `From ${num(r.theta0_deg)}° one swing takes ${num(period)} s, ${longer} longer than the ` +
    `${num(small)} s of the small-swing formula.`;
  if (ratio < 1.01)
    return `A bigger swing takes longer, but at this size you would hardly notice. ${swing}`;
  return (
    `A bigger swing does take longer. ${swing} That formula assumes the pull back to the middle ` +
    "grows in step with the angle, but far out it grows more slowly" +
    (r.theta0_deg > 90 ? ", and above the pivot it gets weaker." : ".")
  );
}

function circleStory(r: ResponseOf["physics.charged_particle"]): string {
  const { radius, period } = r.motion;
  return (
    "Speed helps set the size of the circle but not the time, which depends only on the field, " +
    `the charge and the mass. This particle goes round a circle of radius ${quantity(radius, "m")} ` +
    `in ${quantity(period, "s")}. At twice the speed the circle is twice as big, so it takes just as long.`
  );
}

function eightStory(r: ResponseOf["physics.three_body.figure_eight"]): string {
  const { loops_on_the_eight: kept, kept_the_eight: stayed, turned, ending, period } = r.motion;
  const loops = count(kept, "loop");
  if (r.nudge === 0 && r.mass_ratio === 1)
    return (
      "Three equal stars can chase each other round a figure eight, if they start exactly right. " +
      `These did it for ${loops}, at ${num(period)} years a loop. Each star is always a third of a ` +
      "loop behind the one it follows."
    );
  const off = [
    ...(r.nudge !== 0
      ? [`started ${num(Math.abs(r.nudge!))}% too ${r.nudge! > 0 ? "far out" : "close in"}`]
      : []),
    ...(r.mass_ratio !== 1 ? [`has ${num(r.mass_ratio!, 6)} times the mass of the others`] : []),
  ].join(" and ");
  if (stayed) {
    const way = turned! > 0 ? "anticlockwise" : "clockwise";
    const turn =
      Math.abs(turned!) < 1
        ? "The eight hardly turned."
        : `The eight itself turned ${num(Math.abs(turned!), 2)}° ${way}.`;
    return `These three stars kept chasing each other round a figure eight for all ${loops}, although star 1 ${off}. ${turn}`;
  }
  const lasted =
    kept === 0
      ? "did not finish one loop of the figure eight"
      : `chased each other round the figure eight for ${loops}, then left it`;
  const end = {
    completed: "They were still near each other when the run ended.",
    flew_apart: "The run ends when one star is five sizes from the middle.",
    too_close: "The run stops where two of them nearly hit each other.",
    unpredictable: "The run stops where two calculations of the paths no longer agree.",
  }[ending];
  return `These three stars ${lasted}, because star 1 ${off}. ${end}`;
}

function piStory(r: ResponseOf["physics.collisions.pi"]): string | null {
  if (String(r.collisions) !== r.pi_digits) return null;
  const n = r.collisions.toLocaleString("en");
  return (
    `These blocks collide ${n} times, and π starts ${r.digits > 1 ? `3.${r.pi_digits.slice(1)}` : "with 3"}` +
    `. No energy is lost, so on a graph of the two speeds every collision ` +
    `lands on the same circle and cuts off an equal piece of it. ${n} pieces fit before the small ` +
    "block is too slow to catch the big one, and how many fit depends on π."
  );
}

function kindsOfAir(r: ResponseOf["physics.projectile.drag_comparison"]): string {
  const [linear, squared, none] = [flight(r, "linear"), flight(r, "quadratic"), flight(r, "none")];
  const gap = squared.range / linear.range - 1;
  const both =
    `the ball lands ${metres(linear.range)} away if drag grows with speed and ` +
    `${metres(squared.range)} away if it grows with speed squared`;
  if (Math.abs(gap) < 0.02)
    return (
      `The kind of drag hardly matters here: ${both}. With no air it would land ` +
      `${metres(none.range)} away.`
    );
  return (
    `The kind of drag matters here: ${both}. Both start with the same drag at launch. ` +
    (gap > 0
      ? squared.impact_speed <= r.initial_speed!
        ? "As the ball slows down, the squared kind fades faster, so it takes less off the throw."
        : "While the ball is slow the squared kind is weaker, which counts for more here than the fast fall."
      : "Falling faster than it was thrown, the ball meets more drag from the squared kind.")
  );
}

function airStory(r: ResponseOf["physics.projectile.quadratic_drag"]): string | null {
  const { launch_angle_deg: angle, launch_height: height, drag_constant: drag } = r.parameters;
  const [air, none] = [r.numerical, r.vacuum];
  const wind = r.parameters.wind_speed ?? 0;
  if (wind !== 0 && drag! > 0) {
    const rule =
      "The push of the air depends on the ball's speed through the air, not over the ground.";
    const straight = angle === 90;
    if (air.range < 0)
      return `The wind blew this throw back: it landed ${num(-air.range)} m behind the cannon${straight ? "" : ` instead of ${num(none.range)} m in front`}. ${rule}`;
    if (straight)
      return `Thrown straight up, the ball drifted with the wind: it landed ${num(air.range)} m away. ${rule}`;
    return `With the wind ${wind > 0 ? "behind" : "against"} this throw, it landed ${num(air.range)} m away instead of ${num(none.range)} m with no air. ${rule}`;
  }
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
  const swings = r.periods === 1 ? "one swing" : count(r.periods, "swing");
  const steady = (m: string) => m === "symplectic_euler" || m === "velocity_verlet";
  // Proved for these two while w h < 2: the energy error stays inside a fixed band. The page's
  // own check compares the run with that band, so no closeness limit is chosen here.
  const good = r.energy
    .filter((e) => steady(e.method) && !e.diverged && e.theta < 2)
    .sort((a, b) => a.max_relative_energy_error - b.max_relative_energy_error);
  const rk4 = r.energy.find((e) => e.method === "rk4");
  const euler = r.energy.find((e) => e.method === "euler");
  const bad = r.energy.filter((e) => steady(e.method) && !good.includes(e));
  const lost = rk4 && rk4.final_energy_ratio !== null ? 1 - rk4.final_energy_ratio : null;
  const names = (es: Swings["energy"]) => list(es.map((e) => METHODS[e.method]));

  const out: string[] = [];
  if (good.length > 0) {
    out.push(
      `${capital(names(good))} ${good.length > 1 ? "let the energy swing" : "lets the energy swing"} around the right value, ` +
        `off by ${list(good.map((e) => upTo(e.max_relative_energy_error)))} over ${swings}, without drifting away.`,
    );
  } else if (bad.length > 0) {
    const perSwing = (2 * Math.PI) / bad[0]!.theta;
    out.push(
      `With only about ${num(perSwing, 2)} ${num(perSwing, 2) === "1" ? "step" : "steps"} per swing, the energy blew up for ${names(bad)}.`,
    );
  }
  if (rk4)
    out.push(
      good.length > 0 && lost !== null && Math.abs(lost) < good[0]!.max_relative_energy_error
        ? `RK4 ended closer, ${small(Math.abs(lost))} off, but it loses a little every swing.`
        : rk4Alone(lost, good.length > 0 ? "" : ` over ${swings}`),
    );
  if (euler)
    out.push(
      `Euler adds energy at every step, and ended with ${grown(euler.diverged ? null : euler.final_energy_ratio)}.`,
    );
  return out.join(" ");
}

function rk4Alone(lost: number | null, over: string): string {
  if (lost === null || lost < 0) return `RK4 ended with ${grown(lost === null ? null : 1 - lost)}.`;
  return lost > 0.995
    ? `RK4 lost almost all of its energy${over}.`
    : `RK4 lost ${small(lost)} of its energy${over} and will keep losing it.`;
}

/**
 * The furthest a run's last orbit strays from the exact ellipse, as a share of the distance, and
 * the same after turning the ellipse to where it fits best.
 */
function stray(r: Orbits, path: { x: number[]; y: number[] }): { off: number; turned: number } {
  const { mu, h } = r.orbit;
  const r0 = Math.hypot(r.x0, r.y0);
  // The eccentricity vector points at the closest approach.
  const ex = (r.vy0 * h) / mu - r.x0 / r0;
  const ey = (-r.vx0 * h) / mu - r.y0 / r0;
  const worst = (turn: number) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [ax, ay] = [ex * c - ey * s, ex * s + ey * c];
    return Math.max(
      ...path.x.map((x, i) => {
        const y = path.y[i]!;
        const d = Math.hypot(x, y);
        return Math.abs((d * (1 + (ax * x + ay * y) / d) * mu) / (h * h) - 1);
      }),
    );
  };
  const turns = Array.from({ length: 360 }, (_, i) => worst((i * Math.PI) / 180));
  return { off: turns[0]!, turned: Math.min(...turns) };
}

function orbitStory(r: Orbits): string | null {
  const at = (steps: number) =>
    r.runs
      .filter((x) => x.steps_per_orbit === steps)
      .map((x) => ({
        ...x,
        ...(x.stop_reason || !x.last_orbit_path.x.length
          ? { off: Infinity, turned: Infinity }
          : stray(r, x.last_orbit_path)),
      }))
      .sort((a, b) => a.off - b.off);
  const fine = Math.max(...r.steps_per_orbit);
  const coarse = Math.min(...r.steps_per_orbit);
  const runs = at(fine);
  if (runs.length === 0) return null;
  const planet = r.m2 < r.m1 / 100 ? "the planet" : "the second body";
  const names = (xs: { method: Orbits["methods"][number] }[]) =>
    list(xs.map((x) => METHODS[x.method]));
  const steps = `${fine.toLocaleString("en")} steps per orbit`;
  const euler = runs.find((x) => x.method === "euler");
  const outward =
    euler && (euler.stop_reason === "escape" || (euler.energy_envelope.hi.at(-1) ?? 0) > 0.05);
  const others = outward && runs.length > 1 ? runs.filter((x) => x !== euler) : runs;
  const failed = others.filter((x) => x.off === Infinity);
  const [best, ...rest] = others.filter((x) => x.off < Infinity);
  if (!best)
    return (
      `${capital(names(failed))} lost ${planet} before the end, even with ${steps}. ` +
      "The steps were too long to follow the bend. Try more steps per orbit."
    );
  const drift = `each step goes straight on while the real path bends, so ${planet} drifts outwards`;
  const out = [
    runs.length > 1
      ? `${capital(METHODS[best.method])} came closest to keeping ${planet} in its orbit: ` +
        `with ${steps} it was ${upTo(best.off)} off the true path on the last orbit.`
      : `With ${steps}, ${METHODS[best.method]} was ${upTo(best.off)} off the true path on the last orbit` +
        `${outward ? `: ${drift}` : ""}.`,
  ];
  if (rest.length > 0) {
    const turning = rest.every((x) => x.off > 0.01 && x.turned < x.off / 2);
    out.push(
      `${capital(list(rest.map((x) => `${METHODS[x.method]} was ${upTo(x.off)} off`)))}` +
        `${turning ? ", mostly because the whole orbit slowly turned round" : ""}.`,
    );
  }
  if (failed.length > 0)
    out.push(`${capital(names(failed))} lost it, because the steps were too long.`);
  if (outward && runs.length > 1 && out.length < 3)
    out.push(`Euler ${euler.off < Infinity ? `was ${upTo(euler.off)} off` : "lost it"}: ${drift}.`);
  // What longer steps cost the method that did best.
  const rough = coarse < fine && at(coarse).find((x) => x.method === best.method);
  if (rough && out.length < 3)
    out.push(
      `With only ${coarse.toLocaleString("en")} steps, ${METHODS[best.method]} ${rough.off < Infinity ? `was ${upTo(rough.off)} off` : "lost it"}.`,
    );
  return out.join(" ");
}
