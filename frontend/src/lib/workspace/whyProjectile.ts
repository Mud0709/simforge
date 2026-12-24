/**
 * Why a throw landed where it did, compared with the throw before it, when exactly one setting
 * changed. Range = (average forward speed) × (time in the air), so every reason comes down to
 * those two; a reason is given only if the two throws' own numbers bear it out.
 * whyProjectile.test.ts checks each claim against a separate step-by-step calculation.
 */

export interface Throw {
  speed: number;
  /** Degrees above the ground, 0 to 90. */
  angle: number;
  height: number;
  mass: number;
  /** Linear drag coefficient b; 0 means no air. */
  drag: number;
  gravity: number;
  /** Along the ground, m/s: positive away from the launcher. */
  wind: number;
  range: number;
  time: number;
  peak: number;
}

export type Setting = "speed" | "angle" | "height" | "mass" | "drag" | "gravity" | "wind";

/** Equal up to the rounding of the calculation. */
const equal = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
const up = (a: number, b: number) => b > a && !equal(a, b);
const down = (a: number, b: number) => up(b, a);
/** Up to three significant figures, in plain digits. */
const plain = (v: number) => String(Number(v.toPrecision(3)));

export function whyProjectile(was: Throw, now: Throw, changed: Setting): string {
  if (was.time === 0 && now.time === 0)
    return "At 0° from the ground, the ball never gets off the ground.";
  if (changed === "wind") return windReason(was, now);
  // Without air a wind has nothing to push with, so only drag and a wind together count.
  const blown = [was, now].some((t) => t.wind !== 0 && t.drag > 0);
  if (blown) return reasonInWind(was, now, changed);
  const vertical = was.angle === 90 && now.angle === 90;
  // Nothing ever moves forward here, so the height is the only thing left to talk about.
  if (vertical && !equal(was.peak, now.peak))
    return `Thrown straight up, it ${
      now.height === 0
        ? "lands where it started"
        : `comes back down past where it started and lands ${plain(now.height)} m below`
    }. What changed is how high it went: ${plain(was.peak)} m before, ${plain(now.peak)} m now.`;

  const longer = up(was.time, now.time);
  const sooner = down(was.time, now.time);
  const further = up(was.range, now.range);
  const shorter = down(was.range, now.range);
  // With no air and level ground the range is v² sin 2θ / g exactly.
  const simple = was.drag === 0 && now.drag === 0 && was.height === 0 && now.height === 0;
  const reason = {
    speed: () => speedReason(was, now, { longer, sooner, further, shorter, simple }),
    angle: () => angleReason(was, now, { longer, sooner, further, shorter }),
    height: () =>
      longer && further
        ? "It starts higher, so it takes longer to reach the ground, and it keeps moving forward all that time."
        : sooner && shorter
          ? "It starts lower, so it reaches the ground sooner and has less time to move forward."
          : null,
    mass: () =>
      now.drag === 0
        ? "With no air, mass makes no difference. Gravity pulls harder on a heavier ball, but a heavier ball is also harder to get moving. The two cancel out, so both balls fly the same path."
        : now.mass > was.mass && further
          ? "At the same speed, the air pushes on both balls equally hard. The heavier one is harder to slow down, so it keeps more of its speed."
          : now.mass < was.mass && shorter
            ? "At the same speed, the air pushes on both balls equally hard. The lighter one is easier to slow down, so it loses more of its speed."
            : null,
    drag: () => dragReason(was, now, { longer, sooner, further, shorter }),
    gravity: () => gravityReason(was, now, { longer, sooner, further, shorter, simple }),
  }[changed]();
  return reason ?? facts(was, now, longer, sooner);
}

function windReason(was: Throw, now: Throw): string {
  if (now.drag === 0)
    return "Wind can only push the ball through air resistance. With the drag at 0 there is no air, so the wind makes no difference.";
  const sameTime = equal(was.time, now.time)
    ? " It is in the air for just as long, because this wind blows only sideways."
    : "";
  if (now.angle === 90 && now.wind !== 0)
    return `Thrown straight up, the ball has no speed of its own along the ground, so it drifts the way the wind blows.${sameTime}`;
  if (now.range < 0 && down(was.range, now.range))
    return `The headwind stopped the ball in the air and then blew it back, so it landed behind the cannon.${sameTime}`;
  if (now.wind > was.wind && up(was.range, now.range))
    return `${now.wind > 0 ? "With the wind behind it, the ball is held back less by the air" : "The headwind is weaker, so it holds the ball back less"} the whole way.${sameTime}`;
  if (now.wind < was.wind && down(was.range, now.range))
    return `${now.wind < 0 ? "Against the wind, the ball is held back more by the air" : "With less wind behind it, the ball is held back more by the air"} the whole way.${sameTime}`;
  return facts(was, now, up(was.time, now.time), down(was.time, now.time));
}

/** With a wind the ball can speed up along the ground, so only what still holds is said. */
function reasonInWind(was: Throw, now: Throw, changed: Setting): string {
  const [longer, sooner] = [up(was.time, now.time), down(was.time, now.time)];
  if (changed === "drag" && was.wind > 0 && now.drag > was.drag && up(was.range, now.range))
    return "Drag is also how the wind gets hold of the ball. With more of it, this wind carries the ball further than the air holds it back.";
  return facts(was, now, longer, sooner);
}

interface Moves {
  longer: boolean;
  sooner: boolean;
  further: boolean;
  shorter: boolean;
  simple?: boolean;
}

function speedReason(was: Throw, now: Throw, m: Moves): string | null {
  const [v0, v1] = [was.range / was.time, now.range / now.time];
  if (was.angle === 0 && equal(was.time, now.time) && (m.further || m.shorter))
    return `Both throws are in the air for the same time, because both fall from the same height with no push up or down. This one just covers ${m.further ? "more" : "less"} ground each second.`;
  const n = plain(now.speed / was.speed);
  const square = m.simple
    ? ` With no air, ${n} times the speed gives ${plain((now.speed / was.speed) ** 2)} times the range.`
    : "";
  if (m.longer && m.further && up(v0, v1))
    return `A faster ball stays up longer and covers more ground each second. Both send it further.${square}`;
  if (m.sooner && m.shorter && down(v0, v1))
    return `A slower ball comes down sooner and covers less ground each second. Both make it land shorter.${square}`;
  return null;
}

function angleReason(was: Throw, now: Throw, m: Moves): string | null {
  if (now.angle === 90)
    return "Thrown straight up, it has no forward speed, so it comes straight back down.";
  if (was.angle === 90)
    return "The last throw went straight up and came straight back down. Now some of the speed carries it forward.";
  if (was.time === 0 || now.time === 0)
    return "At 0° from the ground, the ball never gets off the ground.";
  const steeper = now.angle > was.angle;
  const [v0, v1] = [was.range / was.time, now.range / now.time];
  if (steeper ? !(m.longer && down(v0, v1)) : !(m.sooner && up(v0, v1))) return null;
  const times = `${plain(was.time)} s before, ${plain(now.time)} s now`;
  const trade = steeper
    ? `A steeper throw stays up longer (${times}), but covers less ground each second.`
    : `A flatter throw covers more ground each second, but comes down sooner (${times}).`;
  const [low, high] = steeper ? [was.angle, now.angle] : [now.angle, was.angle];
  if (!m.further && !m.shorter)
    return `${trade} Here the two even out, so both throws land in the same place. The best angle is between ${plain(low)}° and ${plain(high)}°.`;
  const outcome = steeper
    ? m.further
      ? "The extra time more than makes up for it"
      : "The extra time doesn't make up for it"
    : m.further
      ? "It still lands further away"
      : "It lands before the extra speed can make up for that";
  // The range rises to one best angle and then falls, so one comparison says which side it is on.
  const best = steeper === m.further ? `more than ${plain(low)}°` : `less than ${plain(high)}°`;
  return `${trade} ${outcome}, so the best angle is ${best}.`;
}

function dragReason(was: Throw, now: Throw, m: Moves): string | null {
  const lower = down(was.peak, now.peak);
  const higher = up(was.peak, now.peak);
  if (now.drag > was.drag && m.shorter)
    return (
      (was.drag === 0
        ? "With no air, nothing slows the ball's forward speed. Now the air pushes back the whole way, so it slows down as it goes."
        : "The air pushes back harder the whole way, so the ball loses more of its forward speed.") +
      (lower && m.sooner ? " It doesn't climb as high either, so it lands sooner." : "")
    );
  if (now.drag < was.drag && m.further)
    return (
      (now.drag === 0
        ? "With no air, nothing slows the ball's forward speed, so it keeps all of it until it lands."
        : "The air pushes back less, so the ball keeps more of its forward speed.") +
      (higher && m.longer ? " It climbs higher too, so it stays up longer." : "")
    );
  return null;
}

function gravityReason(was: Throw, now: Throw, m: Moves): string | null {
  const ratio = plain(Math.max(was.gravity / now.gravity, now.gravity / was.gravity));
  if (now.gravity < was.gravity && m.longer && m.further)
    return (
      "Weaker gravity takes longer to pull the ball down, so it has more time to move forward." +
      (m.simple
        ? ` With no air, gravity ${ratio} times weaker means ${ratio} times the range.`
        : "")
    );
  if (now.gravity > was.gravity && m.sooner && m.shorter)
    return (
      "Stronger gravity pulls the ball down sooner, so it has less time to move forward." +
      (m.simple
        ? ` With no air, gravity ${ratio} times stronger means the range is ${ratio} times smaller.`
        : "")
    );
  return null;
}

/** What is true of any two throws, for the rare pair where no simple reason fits. */
function facts(was: Throw, now: Throw, longer: boolean, sooner: boolean): string {
  const time = longer
    ? "stayed up longer"
    : sooner
      ? "came down sooner"
      : "was in the air for the same time";
  return `It ${time} (${plain(was.time)} s before, ${plain(now.time)} s now).`;
}
