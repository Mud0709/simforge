import type {
  DiscsResponse,
  GasResponse,
  LineResponse,
  OscillatorResponse,
  ResonanceSweepResponse,
  TwoBodyResponse,
} from "@/lib/api/client";
import type { Answers } from "./types";
import { count, num, percent } from "./words";

export const physicsSystems: Answers = {
  "physics.oscillator": swing,
  "physics.oscillator.resonance_sweep": bestPush,
  "physics.collisions.line": (r) => collision(r, "block"),
  "physics.collisions.discs": (r) => collision(r, "disc"),
  "physics.orbits.two_body": orbit,
  "physics.kinetic.gas": pressure,
};

/** Metres, in a power of ten once there would be a row of zeros. */
function metres(v: number): string {
  const a = Math.abs(v);
  if (a === 0 || (a >= 1e-3 && a < 1e6)) return `${num(v)} m`;
  const [m, e] = a.toExponential(2).split("e");
  const power = [...String(Number(e))].map((c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]);
  return `${Number(m)} × 10${power.join("")} m`;
}

/** A share of something, without calling a sliver nothing or almost all of it everything. */
function share(f: number): string {
  if (f < 1e-4) return "less than 0.01%";
  if (f > 0.995) return "more than 99%";
  return percent(f);
}

/**
 * Whether a mass too damped to swing goes past the middle all the same. With no push and
 * β = √(γ² − ω₀²), x(t) changes sign once if v₀/x₀ < −(γ + β), and never otherwise. A run that ends
 * before then doesn't show it.
 */
function crossesOnce({ parameters: p, derived: d }: OscillatorResponse): boolean {
  const [x0, v0] = [p.initial_displacement!, p.initial_velocity!];
  const beta = Math.sqrt(Math.max(0, d.damping_rate ** 2 - d.natural_angular_frequency ** 2));
  // x(t) ∝ A e^(2βt) + B, or 1 + At where β = 0.
  const a = v0 + (d.damping_rate + beta) * x0;
  if (x0 === 0 || a / x0 >= -1e-9 * Math.abs(v0 / x0)) return false;
  const when =
    beta > 1e-9 * d.damping_rate ? Math.log1p((-2 * beta * x0) / a) / (2 * beta) : -x0 / a;
  return when < p.duration!;
}

function swing(r: OscillatorResponse): string | null {
  const { parameters: p, derived: d, steady_state: steady } = r;
  const push = p.drive_amplitude ?? 0;
  const w = p.drive_angular_frequency ?? 0;
  const run = p.duration ?? 0;
  const damped = d.regime !== "undamped";
  // A push that never changes direction only moves the place where the mass would rest.
  const steadyPush = push > 0 && w === 0;

  if (push === 0 || steadyPush) {
    const rest = push / p.spring_constant!;
    const off = Math.abs(p.initial_displacement! - rest);
    if (p.initial_velocity === 0 && off <= 1e-9 * rest)
      return steadyPush
        ? "There is no swing to die out in this run. The mass starts where the steady push and the spring balance, so it stays there."
        : "There is no swing to die out in this run. The mass starts at rest in the middle and nothing pushes it.";
  }
  if (steadyPush)
    return damped
      ? "Damping makes the motion die out here, even with a push. This push never changes " +
          "direction, so it can't keep a swing going. It only holds the spring stretched, and " +
          `the mass settles ${metres(steady?.amplitude ?? push / p.spring_constant!)} from the middle.`
      : "Nothing makes this swing die out, because there is no damping. The push never changes " +
          "direction, so it only moves the middle of the swing to one side.";

  if (push > 0 && !damped)
    return (
      "Nothing makes this swing die out, because there is no damping. " +
      (Math.abs(w / d.natural_angular_frequency - 1) < 1e-12
        ? "The push is exactly in time with the mass, so in the end it adds energy on every swing " +
          "and the swings keep getting bigger."
        : "The push adds energy at some moments and takes it out at others, but no damping " +
          "drains it away.")
    );
  if (push > 0) {
    if (!steady) return null;
    const period = (2 * Math.PI) / w;
    const late =
      run < period
        ? ` One push takes ${num(period)} s, so this run shows only part of a swing.`
        : (r.diagnostics.remaining_transient ?? 0) > 0.05
          ? ` It needs longer than ${num(run)} s to get there.`
          : "";
    return (
      "The push stops this swing from dying out. Damping keeps taking energy away and the push " +
      `keeps putting it back, so the mass settles into swings that reach ${metres(steady.amplitude)} ` +
      `each side of the middle.${late}`
    );
  }

  const limit = `${num(2 * Math.sqrt(p.mass! * p.spring_constant!))} kg/s`;
  switch (d.regime) {
    case "undamped":
      return (
        "Nothing makes this swing die out, because there is no damping. Energy passes back and " +
        "forth between the spring and the moving mass and none is lost, so every swing is as big " +
        "as the first."
      );
    case "critically_damped":
      if (crossesOnce(r))
        return (
          "Damping makes a swing die out, and here there is just enough to stop the mass swinging " +
          "to and fro. It starts fast enough to go past the middle once, then comes back and stops " +
          `there. With any less than ${limit}, it would swing.`
        );
      return (
        "Damping makes a swing die out, and here there is just enough to stop the mass swinging " +
        `at all. It goes back to the middle and stays there. With any less than ${limit}, it ` +
        "would swing."
      );
    case "overdamped":
      if (crossesOnce(r))
        return (
          "Damping makes a swing die out, and here there is so much that the mass can't swing to " +
          "and fro. It starts fast enough to go past the middle once, then drags itself back and " +
          `stops there. With less than ${limit} of damping, it would swing.`
        );
      return (
        "Damping makes a swing die out, and here there is so much that the mass never swings at " +
        "all. It drags itself back to the middle and stops there. With less than " +
        `${limit} of damping, it would swing.`
      );
    case "underdamped": {
      if (d.damped_period == null) return null;
      const lost = -Math.expm1(-d.damping_rate * d.damped_period);
      const size =
        lost < 0.01
          ? `only ${share(lost)} smaller than`
          : lost > 0.99
            ? "less than 1% as big as"
            : `${percent(1 - lost)} as big as`;
      return (
        "Damping makes this swing die out. It pushes against the mass whichever way it moves and " +
        `takes energy out, so each swing is ${size} the one before.`
      );
    }
  }
}

/** "about 0.79 times a second", or "about once every 13 s" when that is easier to picture. */
function rate(w: number): string {
  const perSecond = w / (2 * Math.PI);
  return perSecond >= 0.3
    ? `about ${num(perSecond, 2)} times a second`
    : `about once every ${num(1 / perSecond, 2)} s`;
}

function bestPush(r: ResonanceSweepResponse): string | null {
  const { peak, parameters: p } = r;
  const [low, high] = [p.omega_min!, p.omega_max!];
  const best = peak.exact_angular_frequency;
  const w0 = Math.sqrt(p.spring_constant! / p.mass!);
  const atEdge = `${metres(peak.amplitude)} each side`;

  if (best === null)
    return (
      "The slower you push this one, the further it swings. There is so much damping that no " +
      `faster rate builds up a bigger swing. At the slowest rate tried, ${num(low)} rad/s, it ` +
      `reaches ${atEdge}.`
    );
  if (best <= low)
    return (
      `The mass swings most at the slowest push tried, ${num(low)} rad/s, where it reaches ` +
      `${atEdge}. Its best rate is slower still, about ${num(best)} rad/s, so lower the lowest ` +
      "drive frequency to see the top of the curve."
    );
  if (best >= high)
    return (
      `The mass swings most at the fastest push tried, ${num(high)} rad/s, where it reaches ` +
      `${atEdge}. Its best rate is faster still, about ${num(best)} rad/s, so raise the highest ` +
      "drive frequency to see the top of the curve."
    );
  const found =
    Math.abs(peak.angular_frequency / best - 1) < 0.02 &&
    peak.exact_amplitude !== null &&
    Math.abs(peak.amplitude / peak.exact_amplitude - 1) < 0.02;
  if (!found)
    return (
      `The mass swings most when you push ${rate(best)} (${num(best)} rad/s), but this sweep ` +
      "missed it. The peak is so narrow that it falls between the points. Use more frequencies, " +
      "or a smaller range around that rate."
    );
  // Held steady, the same push would only stretch the spring by F₀/k.
  const still = p.drive_amplitude! / p.spring_constant!;
  return (
    `The mass swings most when you push ${rate(best)} (${num(best)} rad/s), reaching ` +
    `${metres(peak.amplitude)} each side. ` +
    (best / w0 > 0.9
      ? "That is close to the rate it swings at on its own, so most of each push goes the way it " +
        "is already moving."
      : `With no damping it would be ${num(w0)} rad/s, but damping pushes back harder on fast ` +
        "motion, so slower pushes do better here.") +
    (peak.amplitude >= 1.5 * still
      ? ` A steady push of the same strength would only move it ${metres(still)}.`
      : "")
  );
}

function collision(r: LineResponse | DiscsResponse, thing: "block" | "disc"): string | null {
  const things = `${thing}s`;
  const { events_total: hits, wall_events: walls, ke0 } = r;
  const pairs = hits - walls;
  if (hits === 0) {
    if (ke0 === 0) return `There was no collision to look at, because none of the ${things} move.`;
    return (
      "There was no collision in this run, so nothing was lost. " +
      (r.stopped_reason === "duration"
        ? "It ended before anything hit. Run it for longer to see one."
        : `No ${thing} is heading for anything it could hit. Turn one round, or add a wall.`)
    );
  }
  if (!(ke0 > 0)) return null;

  const bouncyPairs = pairs === 0 || r.restitution === 1;
  const bouncyWalls = walls === 0 || r.wall_restitution === 1;
  const none = bouncyPairs && bouncyWalls;
  const lost = Math.max(0, -r.dke_total / ke0);
  const all = lost > 1 - 1e-9;
  const energy = none ? "none" : all ? "all" : share(lost);
  const capped =
    r.stopped_reason === "event_cap"
      ? ` The run stopped at its limit of ${count(hits, "collision")}, so more may follow.`
      : r.stopped_reason === "jam_cap"
        ? " The run stopped at its limit of 100 jams, so more may follow."
        : "";
  const heat = capped || " In real life that energy turns into heat, sound and dents.";

  if (pairs === 0)
    return (
      (none
        ? "A bounce off a wall keeps all the kinetic energy here, but it doesn't keep the momentum. "
        : `Bouncing off the wall lost ${energy} of the kinetic energy, and it didn't keep the momentum either. `) +
      `The wall pushes the ${thing} back, and that push changes its momentum.` +
      (none ? capped : heat)
    );
  if (walls > 0) {
    const where =
      bouncyPairs || bouncyWalls
        ? bouncyPairs
          ? " at the walls"
          : ` when ${things} hit each other`
        : "";
    return (
      `When the ${things} hit each other they kept their total momentum, but each hit on a wall ` +
      "changed it, because the wall pushes back. " +
      (none
        ? `No kinetic energy was lost, because everything here is perfectly bouncy.${capped}`
        : `The run lost ${energy} of the kinetic energy${where}.${heat}`)
    );
  }
  const these = hits === 1 ? "This collision" : `These ${count(hits, "collision")}`;
  const why =
    `Two ${things} push each other equally hard in opposite directions, so the momentum one gains ` +
    "is what the other loses.";
  if (none)
    return (
      `${these} lost nothing: all the momentum and all the kinetic energy were kept. ${why}` +
      (capped || ` These ${things} are perfectly bouncy, so no energy goes into heat.`)
    );
  if (hits === 1 && r.restitution === 0 && r.v_end.length === 2)
    return (
      `This collision kept all the momentum and lost ${energy} of the kinetic energy. ` +
      (all
        ? `The ${things} had equal and opposite momentum, so they stuck together and stopped.`
        : `The ${things} stuck together, which loses as much as a collision can, but they have to ` +
          "keep moving to keep the momentum.") +
      heat
    );
  return `${these} kept all the momentum and lost ${energy} of the kinetic energy. ${why}${heat}`;
}

function orbit(r: TwoBodyResponse): string | null {
  const { e, h, mu, speed0, escape_speed0, periapsis, apoapsis } = r.elements;
  const start = (2 * mu) / escape_speed0 ** 2;
  const speed = `${num((speed0 / escape_speed0) * 100, 2)}%`;
  // How much of the starting velocity points along the line between the bodies.
  const sideways = Math.min(1, Math.abs(h) / (start * speed0));
  const straight = Math.sqrt(1 - sideways ** 2) < 0.01;
  const both = "The starting speed and direction decide the shape of this orbit. ";

  if (e < 1e-9)
    return (
      `${both}It starts straight sideways at 71% of the speed it needs to escape. At that speed ` +
      "gravity bends the path just enough to keep the distance the same, so the orbit is a circle."
    );
  const further = apoapsis / periapsis;
  if (e < 0.1)
    return (
      `${both}Going straight sideways at about 71% of escape speed gives a circle, and this start ` +
      `is close to that${speed === "71%" ? "" : `, at ${speed}`}. So the orbit is nearly round: ` +
      "the farthest point is only " +
      `${share(further - 1)} further away than the closest.`
    );
  const times = `${num(further, 2)} times as far away as the closest`;
  if (straight && Math.abs(start / periapsis - 1) < 0.01)
    return (
      `The starting speed decides the shape of this orbit. A circle needs about 71% of escape ` +
      `speed, and this one starts at ${speed}, so it swings out before gravity pulls it back. Its ` +
      `farthest point is ${times}, and it moves fastest when it is closest.`
    );
  if (straight && Math.abs(start / apoapsis - 1) < 0.01)
    return (
      `The starting speed decides the shape of this orbit. A circle needs about 71% of escape ` +
      `speed, and this one starts at only ${speed}, so gravity pulls it inwards. Its farthest ` +
      `point is ${times}, and it moves fastest when it is closest.`
    );
  return (
    `${both}A circle needs about 71% of escape speed, straight sideways, and this one starts at ` +
    `${speed}${straight ? "" : " and at a slant"}. So the orbit is stretched: its farthest point is ` +
    `${times}, and it moves fastest when it is closest.`
  );
}

function pressure(r: GasResponse): string | null {
  const hits = r.events - r.pair_events;
  if (!(hits > 0)) return null;
  const source =
    "Pressure comes from the discs hitting the walls. Each hit gives the wall a small push, and " +
    `there were ${count(hits, "hit")} in this run. `;
  if (!r.equilibrated || r.z == null || r.z_se == null)
    return (
      `${source}The discs haven't hit each other often enough to settle down, so raise the ` +
      "number of events to get a pressure."
    );
  const extra = r.z - 1;
  if (Math.abs(extra) <= 3 * r.z_se)
    return `${source}The pressure is about the same as in an ideal gas, too close for this run to tell apart.`;
  if (extra < 0) return source.trim();
  return (
    source +
    `The pressure is about ${r.z >= 1.5 ? `${num(r.z, 2)} times that of` : `${percent(extra)} higher than in`} ` +
    "an ideal gas, because the discs take up room and that makes them hit the walls more often."
  );
}
