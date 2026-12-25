/** P23: the star beside the Sun, to one scale, and its yearly shift against far stars. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { px } from "../animation/stage";
import { evenTimes, Stage } from "./Stage";

type R = KitResponses["physics.foundations.stars"];
const MONTHS = 24;
const TRACKS = [{ t: evenTimes(12, 480) }];
/** Roughly the colour a black body of this temperature has to the eye. */
export const starColour = (t: number) =>
  t < 3300
    ? "#ff7b3d"
    : t < 4500
      ? "#ff9d52"
      : t < 5600
        ? "#ffc56b"
        : t < 6500
          ? "#ffe08a"
          : t < 8500
            ? "#fff3d6"
            : t < 15000
              ? "#cfe0ff"
              : "#9dbcff";
/** Far stars that stay where they are: places from 0 to 1 and a size. */
const FAR = [
  [0.1, 0.2, 1.6],
  [0.22, 0.72, 1.1],
  [0.31, 0.38, 1.4],
  [0.4, 0.88, 1.2],
  [0.47, 0.14, 1.2],
  [0.6, 0.64, 1.7],
  [0.68, 0.27, 1.1],
  [0.79, 0.82, 1.4],
  [0.86, 0.46, 1.2],
  [0.93, 0.16, 1.5],
  [0.14, 0.5, 1],
  [0.74, 0.54, 1],
] as const;

export function StarScene({ run: { parameters: p, result: r } }: { run: R }) {
  const colour = starColour(p.temperature!);
  const ratio = r.radius;
  const month = (i: number) => (MONTHS * i) / 480;
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `month ${Math.floor(month(i))}`}>
      {({ index: i }) => {
        const year = (2 * Math.PI * month(i)) / 12;
        return (
          <Stage
            label="The star beside the Sun, and its shift against far stars over two years"
            note={`Left: both to one scale${ratio > 60 || ratio < 1 / 60 ? ", with the smaller one drawn as a dot if it would vanish" : ""}. Right: the view through a telescope while Earth circles the Sun. The shift is hugely enlarged; even the largest is about a coin seen from 3 km away.`}
          >
            {(W, H) => {
              const split = W * 0.5;
              const big = Math.min(split * 0.19, H * 0.33);
              const [star, sun] = ratio >= 1 ? [big, big / ratio] : [big * ratio, big];
              const mid = H * 0.47;
              const base = mid + big + 26;
              const gap = Math.max(18, split * 0.07);
              const left = (split - 2 * Math.max(star, 24) - 2 * Math.max(sun, 24) - gap) / 2;
              const sx = left + Math.max(star, 24);
              const ox = sx + Math.max(star, 24) + gap + Math.max(sun, 24);
              const view = { x: split + 8, w: W - split - 20, y: 14, h: H - 28 };
              const swing = p.parallax! * view.w * 0.42;
              const [vx, vy] = [view.x + view.w / 2, view.y + view.h * 0.4];
              const orbit = Math.min(view.w * 0.13, 30);
              const [ex, ey] = [vx, view.y + view.h - 26];
              const disc = (cx: number, size: number, fill: string, id: string) => (
                <>
                  <circle
                    cx={px(cx)}
                    cy={px(mid)}
                    r={px(size * 1.12 + 3)}
                    fill={fill}
                    opacity={0.25}
                  />
                  <circle
                    cx={px(cx)}
                    cy={px(mid)}
                    r={px(Math.max(1.5, size))}
                    fill={fill}
                    data-testid={id}
                  />
                </>
              );
              return (
                <>
                  <rect width={W} height={H} fill="#0b1020" />
                  {disc(sx, star, colour, "star")}
                  {disc(ox, sun, starColour(5772), "sun")}
                  <Sky x={px(sx)} y={px(Math.min(H - 12, base))}>
                    This star
                  </Sky>
                  <Sky x={px(ox)} y={px(Math.min(H - 12, base))}>
                    Sun
                  </Sky>
                  <rect
                    x={px(view.x)}
                    y={view.y}
                    width={px(view.w)}
                    height={view.h}
                    rx={10}
                    fill="#111a33"
                    stroke="#334155"
                  />
                  {FAR.map(([x, y, s]) => (
                    <circle
                      key={x}
                      cx={px(view.x + x * view.w)}
                      cy={px(view.y + y * view.h * 0.74)}
                      r={s}
                      fill="#cbd5e1"
                    />
                  ))}
                  <path
                    d={`M${px(vx - swing)} ${px(vy + 16)}v6h${px(2 * swing)}v-6`}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                  />
                  <Sky x={px(vx)} y={px(vy + 38)}>{`2p = ${num(2 * p.parallax!)}″`}</Sky>
                  <circle
                    cx={px(vx - swing * Math.cos(year))}
                    cy={px(vy)}
                    r={5.5}
                    fill={colour}
                    data-testid="near-star"
                  />
                  <ellipse
                    cx={px(ex)}
                    cy={px(ey)}
                    rx={px(orbit)}
                    ry={px(orbit * 0.32)}
                    fill="none"
                    stroke="#94a3b8"
                  />
                  <circle cx={px(ex)} cy={px(ey)} r={4} fill={starColour(5772)} />
                  <circle
                    cx={px(ex + orbit * Math.cos(year))}
                    cy={px(ey + orbit * 0.32 * Math.sin(year))}
                    r={3.5}
                    fill="#38bdf8"
                  />
                  <Sky x={px(ex + orbit + 10)} y={px(ey + 4)} anchor="start">
                    Earth
                  </Sky>
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}

/** White text for the night sky, which stays dark in both themes. */
function Sky({
  x,
  y,
  anchor = "middle",
  children,
}: {
  x: number;
  y: number;
  anchor?: "start" | "middle";
  children: string;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={12} fontWeight={600} fill="#e2e8f0">
      {children}
    </text>
  );
}
