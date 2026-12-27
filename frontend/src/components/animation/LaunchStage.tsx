"use client";

/**
 * The launcher's picture: a cannon on the ground (or on a tower), the flight so far, the launch
 * angle, the highest point and the range measured along the ground. One scale serves both axes,
 * so the angle on screen is the real one. The ground, sky and horizon are scenery, not data.
 */
import { type PointerEvent, type ReactNode, useEffect, useId, useRef } from "react";

import { readingText } from "@/lib/workspace/readings";
import { useSize } from "@/lib/workspace/useSize";
import { useFlag } from "../Targets";
import { Arrow, niceStep, plain, px } from "./stage";

export interface Launch {
  speed: number;
  /** Degrees above the horizontal. */
  angle: number;
  height: number;
  gravity: number;
  /** Along the ground, m/s: positive away from the launcher. */
  wind?: number;
}

/** The launch settings of a projectile request, in the picture's terms. */
export const launchOf = (p: {
  initial_speed?: number;
  launch_angle_deg?: number;
  launch_height?: number;
  gravity?: number;
  wind_speed?: number;
}): Launch => ({
  speed: p.initial_speed ?? 0,
  angle: p.launch_angle_deg ?? 0,
  height: p.launch_height ?? 0,
  gravity: p.gravity ?? 9.80665,
  wind: p.wind_speed ?? 0,
});

export interface Path {
  x: readonly number[];
  y: readonly number[];
}

export interface Flight extends Path {
  t: readonly number[];
  /** The sample on screen. */
  sample: number;
  /** Speed at every sample, for the velocity arrows; omitted: no arrows. */
  speed?: readonly number[];
  landed: boolean;
  range?: number;
  maxHeight?: number;
}

export interface Ghost extends Path {
  sample: number;
  label: string;
}

interface Props {
  launch: Launch;
  flight?: Flight | null;
  /** The comparison drawn with the flight (no air, or the exact position). */
  ghost?: Ghost | null;
  /** The run before this one, dotted. */
  before?: (Path & { range?: number }) | null;
  /** Called while the aiming arrow is dragged; omitted: the arrow only shows the settings. */
  onAim?: (aim: { speed: number; angle: number }) => void;
  label: string;
  title: string;
  /** The page's own sky and ground, which turn to night with a dark theme. */
  night?: boolean;
  /** Pixels at the top to leave as empty sky, for a heading laid over the picture. */
  clear?: number;
}

const WORLDS = {
  earth: { sky: "#edf4fb", high: "#cfe1f5", far: "#c3d6e2", near: "#a9c4b4", ground: "#86a873", edge: "#5f8350", grid: "rgba(40,80,130,.10)", ink: "#1a1d24", soft: "#4b5a6e", tick: "#20321a", path: "#2563eb", up: "#17803d", old: "rgba(50,65,90,.42)", steel: "#3d4656", wheel: "#8a5a33" }, // prettier-ignore
  mars: { sky: "#f9e6d6", high: "#eccbb0", far: "#e3bb9f", near: "#cf9877", ground: "#b56d4b", edge: "#8f4e31", grid: "rgba(120,60,30,.12)", ink: "#2b1a12", soft: "#6d4a39", tick: "#2b1208", path: "#2563eb", up: "#126b33", old: "rgba(95,60,45,.45)", steel: "#4a3f40", wheel: "#7c4a2c" }, // prettier-ignore
  moon: { sky: "#1b2030", high: "#0d1018", far: "#2b3040", near: "#454a58", ground: "#8d919b", edge: "#b9bdc6", grid: "rgba(200,215,245,.09)", ink: "#f2f4f8", soft: "#aab3c4", tick: "#14171f", path: "#7eaaff", up: "#5fd08a", old: "rgba(215,225,245,.42)", steel: "#c3c9d5", wheel: "#6f7685" }, // prettier-ignore
} as const;
/** The same colours by name, from `.home-scene` in globals.css. */
const THEMED = Object.fromEntries(
  Object.keys(WORLDS.earth).map((k) => [k, `var(--scene-${k})`]),
) as Record<keyof typeof WORLDS.earth, string>;
const BALL = "#e4570f";
const GROUND = 46;

/** Scenery only: which backdrop suits a gravity of this size. */
const worldFor = (g: number) =>
  WORLDS[g > 0 && g < 2.5 ? "moon" : g > 0 && g < 6 ? "mars" : "earth"];

/** How far this launch would go with no air: used only to frame the picture before a run. */
function vacuumReach({ speed, angle, height, gravity: g }: Launch) {
  const a = (angle * Math.PI) / 180;
  const [vx, vy] = [speed * Math.cos(a), speed * Math.sin(a)];
  const top = height + Math.max(0, vy) ** 2 / (2 * g);
  const time = (vy + Math.sqrt(vy * vy + 2 * g * height)) / g;
  return { x: vx * time, y: top };
}

const maxOf = (v: readonly number[]) => v.reduce((a, b) => Math.max(a, b), 0);
const minOf = (v: readonly number[]) => v.reduce((a, b) => Math.min(a, b), 0);

export function LaunchStage({
  launch,
  flight,
  ghost,
  before,
  onAim,
  label,
  title,
  night = false,
  clear = 0,
}: Props) {
  const [ref, { width: W, height: H }] = useSize<SVGSVGElement>({ width: 900, height: 400 });
  const id = useId();
  const grabbed = useRef(false);
  const flag = useFlag();
  // A finger on the arrow aims; anywhere else on the picture it scrolls the page. Only a
  // listener that is not passive can hold the page still, so React's own handlers will not do.
  useEffect(() => {
    const el = ref.current;
    const hold = (e: TouchEvent) => {
      if (grabbed.current) e.preventDefault();
    };
    el?.addEventListener("touchstart", hold, { passive: false });
    return () => el?.removeEventListener("touchstart", hold);
  }, [ref]);
  const w = night ? THEMED : worldFor(launch.gravity);
  const small = W < 600;
  const left = small ? 40 : 60;

  // The frame: everything drawn fits, with a little room to spare.
  // Nothing is drawn for a setting the form would refuse.
  const usable =
    [launch.speed, launch.angle, launch.height, launch.gravity].every(Number.isFinite) &&
    launch.speed > 0 && launch.gravity > 0 && launch.height >= 0 &&
    launch.angle >= 0 && launch.angle <= 90; // prettier-ignore
  const guess = usable ? vacuumReach(launch) : { x: 10, y: 5 };
  const reachX = Math.max(
    ...(flight ? [maxOf(flight.x)] : [guess.x]),
    ghost ? maxOf(ghost.x) : 0,
    before ? maxOf(before.x) : 0,
    flag ?? 0,
  );
  const reachY = Math.max(
    ...(flight ? [maxOf(flight.y)] : [guess.y]),
    ghost ? maxOf(ghost.y) : 0,
    before ? maxOf(before.y) : 0,
    launch.height || 0,
  );
  // 0 unless a headwind blew a ball back past the launcher.
  const back = Math.min(
    flight ? minOf(flight.x) : 0,
    ghost ? minOf(ghost.x) : 0,
    before ? minOf(before.x) : 0,
  );
  const spanX = Math.max(reachX - back, reachY / 4, 1e-6) * 1.14;
  const spanY = Math.max(reachY * 1.2, reachX / 8, 1e-6);
  const s = Math.min((W - left - 34) / spanX, (H - GROUND - 22 - clear) / spanY);
  const base = H - GROUND;
  const X = (x: number) => left + (x - back) * s;
  const Y = (y: number) => base - y * s;
  const points = (p: Path, upTo = p.x.length - 1) =>
    p.x
      .slice(0, upTo + 1)
      .map((v, i) => `${X(v).toFixed(1)},${Y(p.y[i] as number).toFixed(1)}`)
      .join(" ");

  const angle = Number.isFinite(launch.angle) ? launch.angle : 0;
  const a = (-angle * Math.PI) / 180;
  const x0 = px(X(0));
  const y0 = px(Y(launch.height || 0));
  const at = (r: number, th = a): [number, number] => [
    px(x0 + Math.cos(th) * r),
    px(y0 + Math.sin(th) * r),
  ];

  const stepM = niceStep((W - left) / s, small ? 5 : 10);
  const across: number[] = [];
  const firstMark = Math.ceil((back - (left - 14) / s) / stepM);
  for (let k = Math.min(0, firstMark); X(k * stepM) < W - 14 && k < 60; k++) across.push(k * stepM);
  const up: number[] = [];
  for (let k = 1; Y(k * stepM) > 14 + clear && k < 60; k++) up.push(k * stepM);

  const hill = (rise: number, f: number, shift: number) => {
    let d = `M0 ${base}`;
    for (let x = 0; x <= W + 8; x += 8)
      d += `L${x} ${(base - rise * (1 + 0.45 * Math.sin(x * f + shift) + 0.3 * Math.sin(x * f * 2.3 + shift * 2))).toFixed(1)}`;
    return `${d}L${W} ${base}Z`;
  };

  const text = (
    s: string,
    x: number,
    y: number,
    o: { anchor?: "start" | "middle" | "end"; fill?: string; size?: number; bold?: boolean; halo?: string; testid?: string } = {}, // prettier-ignore
  ) => (
    <text
      x={x}
      y={y}
      textAnchor={o.anchor ?? "start"}
      fill={o.fill ?? w.ink}
      fontSize={o.size ?? 13}
      fontWeight={o.bold ? 650 : 400}
      stroke={o.halo}
      strokeWidth={o.halo ? 4 : undefined}
      paintOrder="stroke"
      strokeLinejoin="round"
      data-testid={o.testid}
    >
      {s}
    </text>
  );

  const arc = (r: number, stroke: string) => {
    const [ex, ey] = at(r);
    return (
      <g fill="none" stroke={stroke} strokeWidth={1.5}>
        <path d={`M${ex} ${ey}A${r} ${r} 0 0 ${angle > 0 ? 1 : 0} ${x0 + r} ${y0}`} />
        <path d={`M${x0 + 18} ${y0}H${x0 + r + 10}`} />
      </g>
    );
  };

  /* ---- aiming ---- */
  const perSpeed = small ? 1.7 : 2.8;
  const aimLength = 52 + Math.min(Math.max(launch.speed || 0, 0) * perSpeed, small ? 90 : 170);
  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    if (!onAim) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [mx, my] = [e.clientX - box.left - x0, y0 - (e.clientY - box.top)];
    if (e.type === "pointerdown") {
      const [tx, ty] = at(aimLength);
      if (Math.hypot(mx + x0 - tx, y0 - my - ty) > 30) return;
      grabbed.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!grabbed.current) return;
    onAim({
      angle: Math.round((Math.atan2(Math.max(0, my), Math.max(0, mx)) * 180) / Math.PI),
      speed: Math.max(1, Math.round((Math.hypot(mx, my) - 52) / perSpeed)),
    });
  };
  const drop = () => {
    grabbed.current = false;
  };

  const cannon = (
    <g>
      <g transform={`translate(${x0} ${y0}) rotate(${-angle})`} fill={w.steel}>
        <path d="M-14 -11L38 -8V8L-14 11A11 11 0 0 1 -14 -11Z" />
        <rect x={34} y={-10} width={7} height={20} rx={2} />
      </g>
      <circle cx={x0} cy={y0} r={14} fill={w.wheel} stroke={w.sky} strokeWidth={2} />
      {[0, 1, 2].map((i) => {
        const q = (i * Math.PI) / 3;
        const [dx, dy] = [px(Math.cos(q) * 10), px(Math.sin(q) * 10)];
        return (
          <path
            key={i}
            d={`M${x0 - dx} ${y0 - dy}L${x0 + dx} ${y0 + dy}`}
            stroke={w.sky}
            strokeWidth={1.5}
          />
        );
      })}
    </g>
  );

  let front: ReactNode;
  if (!flight) {
    const [ex, ey] = at(aimLength);
    const room = ex + 118 < W;
    front = (
      <>
        <Arrow from={at(46)} to={[ex, ey]} colour={w.path} width={4} />
        <circle cx={ex} cy={ey} r={17} fill={w.path} opacity={0.16} />
        {Math.abs(angle) > 4 && arc(62, w.soft)}
        {cannon}
        {usable &&
          text(
            `${plain(launch.speed)} m/s at ${plain(angle)}°`,
            room ? ex + 22 : ex,
            room ? ey + 5 : ey + 34,
            { bold: true, size: 14, halo: w.sky, testid: "aim-label" },
          )}
      </>
    );
  } else {
    front = (
      <FlightLayer
        {...{ flight, launch, X, Y, base, W, points, text, w, cannon, small, x0, clear }}
        angleMark={
          Math.abs(angle) > 4 && (
            <>
              {arc(52, w.ink)}
              {text(`${plain(angle)}°`, at(60, a / 2)[0], at(60, a / 2)[1] + 4, {
                bold: true,
                size: 14,
                halo: w.sky,
                testid: "angle-label",
              })}
            </>
          )
        }
        ghost={ghost ?? null}
      />
    );
  }

  const landedNear =
    flight?.landed &&
    before?.range !== undefined &&
    flight.range !== undefined &&
    Math.abs(X(before.range) - X(flight.range)) < 60;

  return (
    <svg
      ref={ref}
      className="stage"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      onPointerDown={onPointer}
      onPointerMove={onPointer}
      onPointerUp={drop}
      onPointerCancel={drop}
      style={!flight && onAim ? { cursor: "grab" } : undefined}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={w.high} />
          <stop offset="1" stopColor={w.sky} />
        </linearGradient>
      </defs>
      <g aria-hidden="true">
        <rect width={W} height={base} fill={`url(#${id}-sky)`} />
        <path d={hill(34, 0.0062, 1)} fill={w.far} />
        <path d={hill(15, 0.0104, 4)} fill={w.near} />
        <g stroke={w.grid}>
          {across.map((m) => (
            <path key={m} d={`M${px(X(m))} ${clear}V${base}`} />
          ))}
          {up.map((m) => (
            <path key={m} d={`M0 ${px(Y(m))}H${W}`} />
          ))}
        </g>
        {up.map((m) => (
          <g key={m}>
            {text(`${plain(m)} m`, W - 8, px(Y(m)) - 4, { anchor: "end", fill: w.soft, size: 12 })}
          </g>
        ))}
        <rect y={base} width={W} height={GROUND} fill={w.ground} />
        <rect y={base} width={W} height={3} fill={w.edge} />
        {across.map((m) => (
          <g key={m}>
            <path d={`M${px(X(m))} ${base + 3}v7`} stroke={w.tick} strokeWidth={1.5} />
            {text(m ? plain(m) : "0 m", px(X(m)), H - 8, {
              anchor: "middle",
              fill: w.tick,
              size: 12,
            })}
          </g>
        ))}
      </g>
      {before && (
        <g data-testid="path-before">
          <polyline
            points={points(before)}
            fill="none"
            stroke={w.old}
            strokeWidth={2.5}
            strokeDasharray="1 6"
            strokeLinecap="round"
          />
          {before.range !== undefined &&
            !landedNear &&
            text(
              `last run ${readingText({ label: "", value: before.range, unit: "m" })}`,
              Math.min(X(before.range), W - 50),
              base - 9,
              { anchor: "middle", fill: w.soft, size: 12, halo: w.sky },
            )}
        </g>
      )}
      {launch.height > 0 && y0 < base - 18 && (
        <g stroke={w.steel} strokeWidth={3} fill="none">
          <path d={`M${x0 - 9} ${base}V${y0 + 16}M${x0 + 9} ${base}V${y0 + 16}`} />
          <path
            strokeWidth={1.5}
            d={Array.from({ length: Math.floor((base - y0 - 16) / 16) }, (_, i) => {
              const y = base - 16 * i;
              return `M${x0 + (i % 2 ? 9 : -9)} ${y}L${x0 + (i % 2 ? -9 : 9)} ${y - 16}`;
            }).join("")}
          />
          <path strokeWidth={4} d={`M${x0 - 14} ${y0 + 16}h28`} />
        </g>
      )}
      {flag !== null && (
        <g data-testid="target-flag" transform={`translate(${px(X(flag))} ${base})`}>
          <path d="M0 0V-44" stroke={w.ink} strokeWidth={2.5} />
          <path d="M0 -44L26 -36L0 -27Z" fill="#dc2626" />
          <circle r={3.5} fill={w.ink} />
        </g>
      )}
      {Number.isFinite(launch.wind) && !!launch.wind && (
        <WindMark wind={launch.wind} x={W / 2} colour={w.ink} halo={w.sky} />
      )}
      {front}
    </svg>
  );
}

/** The wind's direction and speed, at the top of the sky. */
function WindMark({
  wind,
  x,
  colour,
  halo,
}: {
  wind: number;
  x: number;
  colour: string;
  halo: string;
}) {
  const half = 18 + Math.min(Math.abs(wind), 30);
  const way = Math.sign(wind);
  return (
    <g data-testid="wind">
      <Arrow from={[x - way * half, 34]} to={[x + way * half, 34]} colour={colour} />
      <text
        x={x}
        y={20}
        textAnchor="middle"
        fontSize={13}
        fontWeight={650}
        fill={colour}
        stroke={halo}
        strokeWidth={4}
        paintOrder="stroke"
      >
        {`${wind > 0 ? "Wind" : "Headwind"} ${plain(Math.abs(wind))} m/s`}
      </text>
    </g>
  );
}

/** Everything that moves: the path so far, the marks on it, the ball and its comparison. */
function FlightLayer({
  flight: f,
  launch,
  ghost,
  X,
  Y,
  base,
  W,
  points,
  text,
  w,
  cannon,
  small,
  x0,
  clear,
  angleMark,
}: {
  flight: Flight;
  launch: Launch;
  ghost: Ghost | null;
  X: (x: number) => number;
  Y: (y: number) => number;
  base: number;
  W: number;
  points: (p: Path, upTo?: number) => string;
  text: (s: string, x: number, y: number, o?: { anchor?: "start" | "middle" | "end"; fill?: string; size?: number; bold?: boolean; halo?: string; testid?: string }) => ReactNode; // prettier-ignore
  w: Record<keyof typeof WORLDS.earth, string>;
  cannon: ReactNode;
  small: boolean;
  x0: number;
  clear: number;
  angleMark: ReactNode;
}) {
  const k = f.sample;
  const last = f.t.length - 1;
  const [xNow, yNow] = [f.x[k] as number, f.y[k] as number];
  const [bx, by] = [X(xNow), Y(yNow)];
  const done = f.landed || k === last;

  // Dots at equal times: the first sample at or after each multiple of the gap.
  const gap = niceStep(f.t[last] as number, small ? 5 : 8);
  const dots: number[] = [];
  for (let i = 1, j = 0; j < last; j++)
    if ((f.t[j] as number) >= i * gap) {
      if (j < k) dots.push(j);
      i++;
    }

  const top = f.y.reduce((best, v, i) => (v > (f.y[best] as number) ? i : best), 0);
  const showTop =
    f.maxHeight !== undefined && k >= top && top > 0 && Y(f.maxHeight) < Y(launch.height) - 4;
  const topX = X(f.x[top] as number);
  const topY = Y(f.y[top] as number);

  // The direction comes from the neighbouring samples, the length from the speed.
  const [i0, i1] = [Math.max(0, k - 1), Math.min(last, k + 1)];
  const [dx, dy] = [
    (f.x[i1] as number) - (f.x[i0] as number),
    (f.y[i1] as number) - (f.y[i0] as number),
  ];
  const along = Math.hypot(dx, dy) || 1;
  const fastest = f.speed ? maxOf(f.speed) : 0;
  const scale = f.speed && fastest > 0 ? ((f.speed[k] as number) / fastest) * 62 : 0;

  const ground = base + 14;
  const range =
    f.range === undefined ? null : readingText({ label: "", value: f.range, unit: "m" });
  const rangeText =
    f.range !== undefined && f.range < 0 ? `Landed ${range?.slice(1)} behind` : `Range ${range}`;
  const measured = rangeText.length * 8;
  const different = ghost !== null && ghost.label !== "";

  return (
    <>
      {different && ghost && (
        <polyline
          points={points(ghost, ghost.sample)}
          fill="none"
          stroke={w.soft}
          strokeWidth={2}
          strokeDasharray="7 5"
        />
      )}
      <polyline
        data-testid="path"
        points={points(f, k)}
        fill="none"
        stroke={w.path}
        strokeWidth={3}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {dots.map((j) => (
        <circle
          key={j}
          cx={X(f.x[j] as number)}
          cy={Y(f.y[j] as number)}
          r={3.6}
          fill={w.sky}
          stroke={w.path}
          strokeWidth={2}
        />
      ))}
      {!small && text(`Dots are ${plain(gap)} s apart`, 12, 20 + clear, { fill: w.soft, size: 12 })}
      {cannon}
      {angleMark}
      {showTop && (
        <g data-testid="max-height">
          <path
            d={`M${topX} ${topY + 6}V${base}`}
            stroke={w.ink}
            strokeWidth={1.3}
            strokeDasharray="4 4"
          />
          <circle cx={topX} cy={topY} r={5} fill={w.ink} />
          {text(
            `Maximum height ${readingText({ label: "", value: f.maxHeight, unit: "m" })}`,
            Math.min(Math.max(topX, 92), W - 92),
            Math.max(16, topY - 13),
            { anchor: "middle", bold: true, halo: w.sky },
          )}
        </g>
      )}
      {scale > 0 && !done && (
        <>
          <Arrow from={[bx, by]} to={[bx + (dx / along) * scale, by]} colour={w.path} />
          <Arrow from={[bx, by]} to={[bx, by - (dy / along) * scale]} colour={w.up} />
        </>
      )}
      <circle
        data-testid="marker-numerical"
        data-x={String(xNow)}
        data-y={String(yNow)}
        data-sample={k}
        cx={bx}
        cy={by}
        r={8}
        fill={BALL}
      />
      {ghost && (
        <circle
          data-testid="marker-reference"
          data-x={String(ghost.x[ghost.sample])}
          data-y={String(ghost.y[ghost.sample])}
          data-sample={ghost.sample}
          cx={X(ghost.x[ghost.sample] as number)}
          cy={Y(ghost.y[ghost.sample] as number)}
          r={8}
          fill="none"
          stroke={different ? w.soft : "#fff"}
          strokeWidth={different ? 2 : 1.5}
        />
      )}
      {different &&
        ghost &&
        text(
          ghost.label,
          Math.min(X(ghost.x[ghost.sample] as number) + 13, W - 8 - ghost.label.length * 6.5),
          Y(ghost.y[ghost.sample] as number) - 12,
          { fill: w.soft, size: 12, halo: w.sky },
        )}
      {done && range && (
        <g data-testid="range-mark">
          {Math.abs(bx - x0) > 30 && (
            <>
              <Arrow from={[(x0 + bx) / 2, ground]} to={[bx, ground]} colour={w.tick} width={2} />
              <Arrow from={[(x0 + bx) / 2, ground]} to={[x0, ground]} colour={w.tick} width={2} />
            </>
          )}
          {Math.abs(bx - x0) > measured + 70 ? (
            <>
              <rect
                x={(x0 + bx - measured) / 2 - 7}
                y={ground - 11}
                width={measured + 14}
                height={21}
                fill={w.ground}
              />
              {text(rangeText, (x0 + bx) / 2, ground + 5, {
                anchor: "middle",
                fill: w.tick,
                bold: true,
                size: 15,
              })}
            </>
          ) : (
            // Clear of the angle mark when the ball lands beside the cannon.
            text(rangeText, Math.max(bx + 14, x0 + 74), by - 14, {
              bold: true,
              size: 15,
              halo: w.sky,
            })
          )}
        </g>
      )}
    </>
  );
}
