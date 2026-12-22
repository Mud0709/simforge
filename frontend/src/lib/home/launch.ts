/** The home page's launcher: a throw with no air, from the ground, by the exact formula. */
import { num } from "@/lib/workspace/answers/words";

export const G = 9.80665;

export interface Throw {
  speed: number;
  angle: number;
  range: number;
  maxHeight: number;
  t: number[];
  x: number[];
  y: number[];
}

export function throwBall(speed: number, angle: number, samples = 120): Throw {
  const a = (angle * Math.PI) / 180;
  const [vx, vy] = [speed * Math.cos(a), speed * Math.sin(a)];
  const end = (2 * vy) / G;
  const t = Array.from({ length: samples + 1 }, (_, i) => (end * i) / samples);
  return {
    speed,
    angle,
    range: vx * end,
    maxHeight: (vy * vy) / (2 * G),
    t,
    x: t.map((s) => vx * s),
    // The last sample is the landing: exactly the ground, without the rounding of vy·t − gt²/2.
    y: t.map((s, i) => (i === samples ? 0 : vy * s - (G * s * s) / 2)),
  };
}

/** What a throw did, against the one before it; a reason only when one setting changed. */
export function whatHappened(now: Throw, before: Throw | null): string {
  const far = `${num(now.range)} m`;
  if (!before) return `The ball landed ${far} away. Change the angle and launch it again.`;
  const was = `${num(before.range)} m`;
  const angled = now.angle !== before.angle;
  const faster = now.speed - before.speed;
  if (far === was)
    return angled && faster === 0
      ? `It landed in the same place, ${far} away. The steeper throw is slower across the ground but stays up longer, and here the two cancel out.`
      : `It landed in the same place, ${far} away.`;
  const further = now.range > before.range;
  const first = `It ${further ? "went further" : "didn't go as far"}: ${far} instead of ${was}.`;
  if (angled && faster !== 0)
    return `${first} You changed two things, so change one to see which did it.`;
  if (angled)
    return now.angle > before.angle
      ? `${first} A steeper throw stays up longer but moves forwards more slowly${further ? ", and here the extra time won" : ", and here the lost speed cost more"}.`
      : `${first} A flatter throw moves forwards faster but lands sooner${further ? ", and here the extra speed won" : ", and here the lost time cost more"}.`;
  return faster > 0
    ? `${first} A faster ball moves forwards faster and stays up longer.`
    : `${first} A slower ball moves forwards more slowly and lands sooner.`;
}
