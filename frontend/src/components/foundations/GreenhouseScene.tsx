/** P19: sunlight in, infrared out. Each flow is as wide as its power, and the ground warms up. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.greenhouse"];
const SECONDS = 12;
const TIMES = evenTimes(SECONDS, 240); // one for every point of the curve
const TRACKS = [{ t: TIMES }];
const SUN = "#eab308";

/** A flow of energy from one height to another: a band with its power as width, and moving waves. */
function Flow({
  x,
  from,
  to,
  width,
  colour,
  tau,
  text,
  side = "start",
}: {
  x: number;
  from: number;
  to: number;
  width: number;
  colour: string;
  tau: number;
  text: string;
  side?: "start" | "end";
}) {
  if (width < 0.4) return null;
  const down = to > from ? 1 : -1;
  const head = Math.min(Math.abs(to - from) * 0.4, 8 + width * 0.35);
  const half = width / 2 + 5;
  return (
    <g>
      <path
        d={`M${px(x - width / 2)} ${px(from)}V${px(to - down * head)}H${px(x - half)}L${px(x)} ${px(to)}L${px(x + half)} ${px(to - down * head)}H${px(x + width / 2)}V${px(from)}Z`}
        fill={colour}
        opacity={0.32}
      />
      <path
        d={`M${px(x)} ${px(from)}V${px(to - down * head)}`}
        stroke={colour}
        strokeWidth={3}
        strokeDasharray="9 11"
        strokeDashoffset={px(-((tau * 34) % 20))}
      />
      <Label
        x={px(x + (side === "start" ? half + 4 : -half - 4))}
        y={px((from + to) / 2 + 4)}
        anchor={side}
        size={12}
      >
        {text}
      </Label>
    </g>
  );
}

export function GreenhouseScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const curve = lines.find((l) => l.id === "time")!;
  const share = p.absorbed! / 100;
  const settled = r.surface_temperature;
  const most = Math.max(settled, ...curve.y);
  const largest = Math.max(r.average_sunlight, r.ground_emits * (most / settled) ** 4);
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `year ${num(curve.x[i]!, 2)}`}>
      {({ index: i, read, tau }) => {
        const emits = (k: number) => r.ground_emits * (curve.y[k]! / settled) ** 4;
        const [now, told] = [emits(i), emits(read.index)];
        const taken = r.sunlight_absorbed + (share * told) / 2;
        return (
          <Stage
            label="Energy flowing between the Sun, the ground, the atmosphere and space"
            live={`Year ${num(curve.x[read.index]!, 2)}: the ground is at ${num(curve.y[read.index]!)} K. It takes in ${num(taken)} W/m² and gives off ${num(told)} W/m².`}
            note="Yellow is sunlight, red is infrared. Each arrow is as wide as its power in W/m²."
          >
            {(W, H) => {
              const [sky, ground] = [H * 0.42, H - 34];
              const thick = Math.max(24, H * 0.09);
              const phone = W < 520;
              const plot = W - (phone ? 46 : 90);
              const wide = (v: number) => (v / largest) * Math.min(64, plot * 0.12);
              const at = (part: number) => plot * part;
              const said = (v: number) => num(v);
              const [low, high] = [Math.min(200, ...curve.y), Math.max(340, most)];
              const [top, foot] = [34, H - 58];
              const level = foot - ((curve.y[i]! - low) / (high - low)) * (foot - top);
              const tx = W - (phone ? 26 : 48);
              return (
                <>
                  <rect
                    y={px(sky)}
                    width={px(plot + 8)}
                    height={px(thick)}
                    fill={COLOURS.purple}
                    opacity={px(0.05 + 0.3 * share)}
                  />
                  <Label x={10} y={px(sky - 8)} anchor="start" size={12}>
                    {phone ? "gases" : "atmosphere"}
                  </Label>
                  <rect y={px(ground)} width={px(plot + 8)} height={34} fill="#3f7d4e" />
                  <Flow
                    x={at(0.2)}
                    from={0}
                    to={ground}
                    width={wide(r.average_sunlight)}
                    colour={SUN}
                    tau={tau}
                    text={said(r.average_sunlight)}
                    side="end"
                  />
                  <Flow
                    x={at(0.32)}
                    from={ground}
                    to={2}
                    width={wide(r.reflected)}
                    colour={SUN}
                    tau={tau}
                    text={said(r.reflected)}
                  />
                  <Flow
                    x={at(0.53)}
                    from={ground}
                    to={sky + thick}
                    width={wide(now)}
                    colour="#dc2626"
                    tau={tau}
                    text={said(told)}
                  />
                  <Flow
                    x={at(0.53)}
                    from={sky}
                    to={2}
                    width={wide((1 - share) * now)}
                    colour="#dc2626"
                    tau={tau}
                    text={said((1 - share) * told)}
                  />
                  <Flow
                    x={at(0.76)}
                    from={sky + thick}
                    to={ground}
                    width={wide((share * now) / 2)}
                    colour="#dc2626"
                    tau={tau}
                    text={said((share * told) / 2)}
                  />
                  <Flow
                    x={at(0.76)}
                    from={sky}
                    to={2}
                    width={wide((share * now) / 2)}
                    colour="#dc2626"
                    tau={tau}
                    text={said((share * told) / 2)}
                  />
                  <rect
                    x={px(tx - 7)}
                    y={top - 8}
                    width={14}
                    height={px(foot - top + 16)}
                    rx={7}
                    fill="none"
                    stroke={INK}
                    strokeWidth={1.5}
                  />
                  <circle cx={px(tx)} cy={px(foot + 14)} r={13} fill="#dc2626" />
                  <rect
                    x={px(tx - 4)}
                    y={px(level)}
                    width={8}
                    height={px(foot + 8 - level)}
                    fill="#dc2626"
                    data-testid="mercury"
                  />
                  <Label x={px(tx)} y={16} size={12}>
                    {`${num(curve.y[read.index]!)} K`}
                  </Label>
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
