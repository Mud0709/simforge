/** P4: the ride down the track, or the motor's lift, with the energy at each moment as bars. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.energy"];

interface Bar {
  name: string;
  value: number;
  colour: string;
}

/** Bars that share one scale: `full` joules fill the height. */
function Bars({
  bars,
  full,
  x,
  y,
  height,
}: {
  bars: Bar[];
  full: number;
  x: number;
  y: number;
  height: number;
}) {
  return bars.map((b, i) => {
    const h = full > 0 ? px((b.value / full) * height) : 0;
    const left = x + i * 62;
    return (
      <g key={b.name}>
        <rect x={left} y={y - height} width={40} height={height} fill="var(--surface)" />
        <rect x={left} y={y - h} width={40} height={h} fill={b.colour} />
        <Label x={left + 20} y={Math.max(16, y - h - 6)} size={12}>
          {whole(b.value)} J
        </Label>
        <Label x={left + 20} y={y + 16} size={12} colour={b.colour}>
          {b.name}
        </Label>
      </g>
    );
  });
}

/** A line of the run read at x, straight between the points the run gives. */
function read(line: { x: number[]; y: number[] } | undefined, x: number): number {
  if (!line) return 0;
  const i = line.x.findIndex((v) => v >= x);
  if (i <= 0) return line.y[i < 0 ? line.y.length - 1 : 0]!;
  const [x0, x1, y0, y1] = [line.x[i - 1]!, line.x[i]!, line.y[i - 1]!, line.y[i]!];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

function TrackScene({ run }: { run: R }) {
  const p = run.parameters;
  const ride = run.result.track!;
  const line = (id: string) => run.lines.find((l) => l.id === id);
  const still = ride.outcome === "never_starts";
  const tracks = useMemo(() => [{ t: ride.times }], [ride]);
  const track = line("track")!;
  const highest = Math.max(...track.y);

  const draw = (i: number) => {
    const [x, y] = [ride.distances[i]!, ride.heights[i]!];
    const last = i === ride.distances.length - 1;
    const [potential, heat] = [read(line("potential"), x), read(line("thermal"), x)];
    const kinetic = Math.max(0, ride.start_energy - potential - heat);
    const bars = [
      { name: "Height", value: potential, colour: COLOURS.green },
      { name: "Moving", value: kinetic, colour: COLOURS.blue },
      { name: "Heat", value: heat, colour: COLOURS.orange },
    ];
    const note = still
      ? "The resistance holds it at the start."
      : last && ride.outcome === "stops"
        ? `It stops ${whole(x)} m along, ${whole(y)} m up.`
        : `${whole(x)} m along, ${whole(y)} m up. The three bars always add up to ${whole(ride.start_energy)} J.`;
    const scales = (W: number, H: number) => {
      const sx = (W - 250) / p.length!;
      return [sx, Math.min(sx * 1.6, (H - 70) / highest)] as const;
    };
    const uneven = (W: number, H: number) => {
      const [sx, sy] = scales(W, H);
      return Math.abs(sy / sx - 1) > 0.02;
    };
    return (
      <Stage
        label="Ball on a track with its energy as bars"
        note={(W, H) =>
          uneven(W, H) ? `${note} Heights and lengths are drawn to different scales.` : note
        }
      >
        {(W, H) => {
          const room = 210;
          const floor = H - 30;
          const wide = W - room - 40;
          const [sx, sy] = scales(W, H);
          const at = (d: number, h: number) => `${px(20 + d * sx)},${px(floor - h * sy)}`;
          const ground = track.x.map((d, k) => at(d, track.y[k]!)).join(" ");
          const [bx, by] = at(x, y).split(",").map(Number) as [number, number];
          return (
            <>
              <polygon
                points={`20,${floor} ${ground} ${20 + wide},${floor}`}
                fill="var(--surface)"
              />
              <polyline points={ground} fill="none" stroke={SOFT} strokeWidth={3} />
              <path d={`M0 ${floor}H${W - room}`} stroke={SOFT} strokeWidth={2} />
              <circle cx={bx} cy={by - 11} r={11} fill="#e4570f" data-testid="ball" />
              <Bars
                bars={bars}
                full={ride.start_energy}
                x={W - room + 14}
                y={floor}
                height={floor - 34}
              />
            </>
          );
        }}
      </Stage>
    );
  };
  return still ? (
    draw(0)
  ) : (
    <AnimationPlayer tracks={tracks}>{({ index }) => draw(index)}</AnimationPlayer>
  );
}

function MotorScene({ run }: { run: R }) {
  const p = run.parameters;
  const m = run.result.motor!;
  const tracks = useMemo(() => [{ t: evenTimes(p.time!) }], [p.time]);
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => {
        const part = tau / p.time!;
        return (
          <Stage
            label="Motor lifting a load with its energy as bars"
            note={`After ${whole(tau)} s the load is ${whole(p.height! * part)} m up.`}
          >
            {(W, H) => {
              const floor = H - 30;
              const x = Math.max(70, (W - 210) / 2);
              const y = floor - 40 - part * (floor - 130);
              return (
                <>
                  <path d={`M0 ${floor}H${W - 210}`} stroke={SOFT} strokeWidth={2} />
                  <rect x={x - 38} y={14} width={76} height={34} rx={5} fill={SOFT} />
                  <text
                    x={x}
                    y={36}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={600}
                    fill="var(--surface)"
                  >
                    Motor
                  </text>
                  <path d={`M${x} 48V${px(y)}`} stroke={INK} strokeWidth={2} />
                  <rect
                    x={x - 22}
                    y={px(y)}
                    width={44}
                    height={40}
                    rx={4}
                    fill="#e4570f"
                    data-testid="load"
                  />
                  <Bars
                    bars={[
                      { name: "Taken in", value: m.input_energy * part, colour: COLOURS.purple },
                      { name: "Useful", value: m.useful_energy * part, colour: COLOURS.blue },
                      { name: "Wasted", value: m.wasted_energy * part, colour: COLOURS.orange },
                    ]}
                    full={m.input_energy}
                    x={W - 196}
                    y={floor}
                    height={floor - 34}
                  />
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}

export function EnergyScene({ run }: { run: R }) {
  return run.result.track ? <TrackScene run={run} /> : <MotorScene run={run} />;
}
