import { describe, expect, it } from "vitest";

import { type Setting, type Throw, whyProjectile } from "./whyProjectile";

type Inputs = Pick<Throw, Setting>;
const BASE: Inputs = {
  speed: 20,
  angle: 45,
  height: 0,
  mass: 1,
  drag: 0.1,
  gravity: 9.80665,
  wind: 0,
};

/**
 * An independent flight: Runge-Kutta steps on the forces alone, with no formula for the answer.
 * The landing is found by shrinking the last step. 400 steps give the range to about 1e-9, which
 * is far finer than any difference compared here.
 */
function fly(p: Inputs): Throw {
  const r = (p.angle * Math.PI) / 180;
  const k = p.drag / p.mass;
  const f = (q: number[]) => [q[2]!, q[3]!, -k * (q[2]! - p.wind), -p.gravity - k * q[3]!];
  const add = (a: number[], b: number[], h: number) => a.map((v, i) => v + h * b[i]!);
  const step = (q: number[], h: number) => {
    const a = f(q);
    const b = f(add(q, a, h / 2));
    const c = f(add(q, b, h / 2));
    const d = f(add(q, c, h));
    return q.map((v, i) => v + (h / 6) * (a[i]! + 2 * b[i]! + 2 * c[i]! + d[i]!));
  };
  const root = (g: (h: number) => number, h: number) => {
    let [lo, hi] = [0, h];
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (g(m) > 0) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const vy = p.speed * Math.sin(r);
  // The flight without air is never shorter in time than about this, so 400 steps cover it.
  const h = (vy + Math.sqrt(vy * vy + 2 * p.gravity * p.height)) / p.gravity / 400;
  let q = [0, p.height, p.angle === 90 ? 0 : p.speed * Math.cos(r), vy];
  let t = 0;
  let peak = p.height;
  while (h > 0) {
    const n = step(q, h);
    if (q[3]! > 0 && n[3]! <= 0) {
      const now = q;
      peak = step(
        now,
        root((d) => step(now, d)[3]!, h),
      )[1]!;
    }
    if (n[1]! <= 0) {
      const now = q;
      const d = root((e) => step(now, e)[1]!, h);
      q = step(now, d);
      t += d;
      break;
    }
    q = n;
    t += h;
  }
  return { ...p, range: q[0]!, time: t, peak };
}

const why = (from: Partial<Inputs>, to: Partial<Inputs>) => {
  const [a, b] = [
    { ...BASE, ...from },
    { ...BASE, ...from, ...to },
  ];
  return whyProjectile(fly(a), fly(b), Object.keys(to)[0] as Setting);
};

describe("why a throw changed", () => {
  it("angle: the reason depends on which side of the best angle you are", () => {
    expect(why({ angle: 20 }, { angle: 40 })).toMatch(
      /stays up longer.*more than makes up for it.*more than 20°/,
    );
    expect(why({ angle: 50 }, { angle: 70 })).toMatch(
      /stays up longer.*doesn't make up for it.*less than 70°/,
    );
    expect(why({ angle: 70 }, { angle: 50 })).toMatch(
      /comes down sooner.*still lands further.*less than 70°/,
    );
    expect(why({ angle: 40 }, { angle: 20 })).toMatch(
      /comes down sooner.*lands before.*more than 20°/,
    );
  });

  it("angle: 30° and 60° with no air land in the same place", () => {
    expect(why({ angle: 30, drag: 0 }, { angle: 60 })).toMatch(/even out.*between 30° and 60°/);
  });

  it("angle: straight up, and flat on the ground", () => {
    expect(why({}, { angle: 90 })).toContain("no forward speed");
    expect(why({ angle: 90 }, { angle: 45 })).toContain("carries it forward");
    expect(why({}, { angle: 0 })).toContain("never gets off the ground");
  });

  it("mass matters only with air", () => {
    expect(why({ drag: 0 }, { mass: 5 })).toContain("mass makes no difference");
    expect(why({}, { mass: 5 })).toContain("harder to slow down");
    expect(why({}, { mass: 0.2 })).toContain("easier to slow down");
  });

  it("air: added, removed, more and less", () => {
    expect(why({ drag: 0 }, { drag: 0.1 })).toMatch(/slows down as it goes.*lands sooner/);
    expect(why({}, { drag: 0 })).toMatch(/keeps all of it.*stays up longer/);
    expect(why({}, { drag: 0.4 })).toContain("pushes back harder");
    expect(why({ drag: 0.4 }, { drag: 0.1 })).toContain("pushes back less");
  });

  it("speed: twice over, squared with no air, and the same time for a flat throw", () => {
    expect(why({}, { speed: 30 })).toBe(
      "A faster ball stays up longer and covers more ground each second. Both send it further.",
    );
    expect(why({ drag: 0 }, { speed: 40 })).toContain("2 times the speed gives 4 times the range");
    expect(why({}, { speed: 10 })).toContain("Both make it land shorter");
    expect(why({ angle: 0, height: 10 }, { speed: 30 })).toMatch(/same time.*more ground/);
  });

  it("height and gravity: more or less time to move forward", () => {
    expect(why({}, { height: 10 })).toContain("takes longer to reach the ground");
    expect(why({ height: 10 }, { height: 0 })).toContain("reaches the ground sooner");
    expect(why({}, { gravity: 1.62 })).toContain("more time to move forward.");
    expect(why({ drag: 0 }, { gravity: 9.80665 / 6 })).toContain("6 times the range");
    expect(why({ gravity: 1.62 }, { gravity: 9.80665 })).toContain("less time");
  });

  it("straight up: talks about the height, since the range is 0", () => {
    expect(why({ angle: 90, drag: 0, gravity: 10 }, { speed: 40 })).toContain(
      "20 m before, 80 m now",
    );
    expect(why({ angle: 90, height: 0 }, { speed: 40 })).toContain("lands where it started");
    expect(why({ angle: 90, height: 50 }, { speed: 40 })).toContain("lands 50 m below");
    expect(why({ angle: 90, drag: 0 }, { mass: 3 })).toContain("mass makes no difference");
  });

  it("wind: pushes only through the air, along the ground, for the same time", () => {
    expect(why({ drag: 0 }, { wind: 10 })).toContain("the wind makes no difference");
    expect(why({}, { wind: 10 })).toMatch(/held back less by the air.*in the air for just as long/);
    expect(why({}, { wind: -10 })).toContain("held back more by the air");
    expect(why({ angle: 90 }, { wind: -10 })).toMatch(/straight up.*drifts the way the wind blows/);
    expect(why({ wind: -10 }, { wind: -5 })).toContain("headwind is weaker");
    expect(why({ wind: 10 }, { wind: 5 })).toContain("less wind behind it");
    expect(why({ angle: 80, drag: 0.5 }, { wind: -30 })).toContain("landed behind the cannon");
    expect(why({ wind: 40 }, { drag: 0.5 })).toContain("carries the ball further");
  });

  it("wind: never claims what the two flights do not show", () => {
    const winds = [-40, -10, -2, 0, 2, 10, 40];
    let said = 0;
    for (const angle of [0, 30, 60, 90])
      for (const height of [0, 20])
        for (const drag of [0, 0.05, 0.5])
          for (const from of winds)
            for (const to of winds) {
              if (from === to) continue;
              const p = { ...BASE, angle, height, drag };
              const [was, now] = [fly({ ...p, wind: from }), fly({ ...p, wind: to })];
              const text = whyProjectile(was, now, "wind");
              const shown = `${JSON.stringify(p)} ${from} to ${to}: ${text}`;
              if (/no difference/.test(text)) expect(now.range, shown).toBeCloseTo(was.range, 6);
              if (/held back less|is weaker, so it holds/.test(text))
                expect(now.range, shown).toBeGreaterThan(was.range);
              if (/held back more|blew it back/.test(text))
                expect(now.range, shown).toBeLessThan(was.range);
              if (/drifts the way/.test(text))
                expect(Math.sign(now.range), shown).toBe(Math.sign(to));
              if (/behind the cannon/.test(text)) expect(now.range, shown).toBeLessThan(0);
              if (/just as long/.test(text)) expect(now.time, shown).toBeCloseTo(was.time, 6);
              said++;
            }
    expect(said).toBe(4 * 2 * 3 * 42);
  });

  /**
   * Every pair of values on a grid of the page's sliders, one setting moved at a time. Each phrase
   * is a claim, and the claim is checked on the independent flights, not on the inputs.
   */
  it("never says anything the two flights do not show", () => {
    const grid: Record<Setting, number[]> = {
      speed: [2, 12, 25, 40],
      angle: [0, 15, 35, 44, 60, 80, 90],
      height: [0, 3, 30],
      mass: [0.1, 1, 5],
      drag: [0, 0.02, 0.1, 0.5],
      gravity: [1.62, 3.71, 9.80665],
      wind: [0],
    };
    const settings = Object.keys(grid) as Setting[];
    const flights = new Map<string, Throw>();
    const at = (p: Inputs) => {
      const key = JSON.stringify(p);
      if (!flights.has(key)) flights.set(key, fly(p));
      return flights.get(key)!;
    };
    let all: Inputs[] = [BASE];
    for (const s of settings) all = all.flatMap((p) => grid[s].map((v) => ({ ...p, [s]: v })));

    let pairs = 0;
    let plainFacts = 0;
    const wrong: string[] = [];
    for (const p of all) {
      const a = at(p);
      for (const s of settings)
        for (const v of grid[s]) {
          if (v === p[s]) continue;
          const b = at({ ...p, [s]: v });
          if (s !== "angle" && (a.time === 0 || p.angle === 0) && (a.time === 0 || b.time === 0))
            continue; // no flight to compare
          const text = whyProjectile(a, b, s);
          pairs++;
          if (/^It (stayed|came|was)/.test(text)) plainFacts++;
          const tol = 1e-7;
          const speed = (x: Throw) => x.range / x.time;
          const claims: [RegExp, boolean][] = [
            [/stays? up longer|takes longer|more time/, b.time > a.time - tol],
            [
              /comes down sooner|lands sooner|reaches the ground sooner|less time/,
              b.time < a.time + tol,
            ],
            [/same time/, Math.abs(b.time - a.time) < tol],
            [/covers more ground|keeps (more|all) of/, speed(b) > speed(a) - tol],
            [/less ground|slows down as it goes|loses more/, speed(b) < speed(a) + tol],
            [/send it further|still lands further|more than makes up/, b.range > a.range],
            [/land shorter|doesn't make up|lands before/, b.range < a.range],
            [/climbs higher/, b.peak > a.peak - tol],
            [/climb as high/, b.peak < a.peak + tol],
            [/cancel|even out|no difference/, Math.abs(b.range - a.range) < 1e-5],
          ];
          for (const [phrase, holds] of claims)
            if (phrase.test(text) && !holds)
              wrong.push(`${s} ${p[s]}→${v} ${JSON.stringify(p)}: ${text}`);
        }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(pairs).toBeGreaterThan(30_000);
    // Nearly every pair has a real reason, not just the times.
    expect(plainFacts / pairs).toBeLessThan(0.01);
  }, 60_000);

  it("says truly which side the best angle is on", () => {
    for (const drag of [0, 0.1, 0.5])
      for (const height of [0, 5, 30]) {
        const p = { ...BASE, drag, height };
        const ranges = Array.from({ length: 90 }, (_, a) => fly({ ...p, angle: a }).range);
        const best = ranges.indexOf(Math.max(...ranges));
        for (let a = 1; a < 85; a += 7)
          for (const b of [a + 1, a + 4]) {
            const text = whyProjectile(fly({ ...p, angle: a }), fly({ ...p, angle: b }), "angle");
            const more = /more than (\d+)°/.exec(text);
            const less = /less than (\d+)°/.exec(text);
            expect(more || less || /even out/.test(text)).toBeTruthy();
            // The scan finds the best whole degree, which is within 1° of the best angle.
            if (more) expect(best + 1).toBeGreaterThan(Number(more[1]));
            if (less) expect(best - 1).toBeLessThan(Number(less[1]));
          }
      }
  });
});
