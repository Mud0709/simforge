/** P27: a rod on rails, a turning coil or a fading field, with the current it drives and a meter. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Arrow, INK, px, SOFT } from "../animation/stage";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.induction"];
const STEPS = 480;
const TRACKS = [{ t: evenTimes(8, STEPS) }];

/** A voltmeter: the needle leans by the voltage as a share of the largest. */
function Meter({
  x,
  y,
  r,
  share,
  text,
}: {
  x: number;
  y: number;
  r: number;
  share: number;
  text: string;
}) {
  const lean = share * 1.05;
  return (
    <g>
      <path
        d={`M${px(x - r)} ${px(y)}A${r} ${r} 0 0 1 ${px(x + r)} ${px(y)}Z`}
        fill="var(--surface)"
        stroke={INK}
        strokeWidth={2}
      />
      <path d={`M${px(x)} ${px(y - r + 3)}v9`} stroke={SOFT} strokeWidth={2} />
      <path
        d={`M${px(x)} ${px(y)}L${px(x + 0.8 * r * Math.sin(lean))} ${px(y - 0.8 * r * Math.cos(lean))}`}
        stroke={COLOURS.orange}
        strokeWidth={3}
        strokeLinecap="round"
        data-testid="needle"
      />
      <Label x={px(x)} y={px(y + 20)}>
        {text}
      </Label>
    </g>
  );
}

/** The field through the page: crosses go in, dots come out; stronger ones are larger. */
function Through({
  x,
  y,
  wide,
  tall,
  b,
  gap = 44,
}: {
  x: number;
  y: number;
  wide: number;
  tall: number;
  b: number;
  gap?: number;
}) {
  const [nx, ny] = [Math.max(1, Math.floor(wide / gap)), Math.max(1, Math.floor(tall / gap))];
  const s = 6 * Math.min(1, Math.abs(b));
  if (s < 0.3) return null;
  return (
    <g stroke={COLOURS.blue} strokeWidth={2} opacity={0.65}>
      {Array.from({ length: nx * ny }, (_, k) => {
        const [cx, cy] = [
          px(x + ((k % nx) + 0.5) * (wide / nx)),
          px(y + (Math.floor(k / nx) + 0.5) * (tall / ny)),
        ];
        return b > 0 ? (
          <path
            key={k}
            d={`M${px(cx - s)} ${px(cy - s)}L${px(cx + s)} ${px(cy + s)}M${px(cx - s)} ${px(cy + s)}L${px(cx + s)} ${px(cy - s)}`}
          />
        ) : (
          <circle key={k} cx={cx} cy={cy} r={px(s * 0.6)} fill={COLOURS.blue} />
        );
      })}
    </g>
  );
}

export function InductionScene({ run: { parameters: p, result: r, lines } }: { run: R }) {
  const emf = lines.find((l) => l.id === "emf")!;
  const time = (i: number) => (r.duration * i) / STEPS;
  /** A line's value at a frame. Sines of whole turns miss 0 by rounding: that is 0 here. */
  const near = (y: number[], i: number) => {
    const v = y[Math.floor(i / 2)]!;
    return Math.abs(v) < 1e-9 * Math.max(...y.map(Math.abs)) ? 0 : v;
  };
  const at = (i: number) => near(emf.y, i);
  const strongest = Math.max(p.field!, Math.abs(p.end_field!), 1e-12);
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `${num(time(i))} s`}>
      {({ index: i, read, tau }) => {
        const [now, told] = [at(i), at(read.index)];
        const share = r.emf === 0 ? 0 : now / Math.abs(r.emf);
        const reads = `${num(told)} V`;
        // The dashes run along the current; their speed says how strong it is.
        const flow = (sense: number) => px(-((tau * 46 * share * sense) % 24));
        const wire = {
          fill: "none",
          stroke: COLOURS.orange,
          strokeWidth: 4,
          strokeDasharray: "12 12",
        };
        const meter = (W: number, H: number) => {
          const size = W < 520 ? 34 : 48;
          return <Meter x={W - size - 16} y={H / 2 + 10} r={size} share={share} text={reads} />;
        };
        if (p.setup === "rod")
          return (
            <Stage
              label="A rod sliding on two rails through a magnetic field, with the current it drives"
              live={`After ${num(time(read.index))} s the flux is ${num(near(lines[0]!.y, read.index))} Wb, and the voltage is ${reads}.`}
              note="Crosses: the field points into the page. Orange dashes run with the current, green is the motion, purple the force of the field on the rod."
            >
              {(W, H) => {
                const [left, right] = [W * 0.08, W - (W < 520 ? 104 : 150)];
                const [top, foot] = [H * 0.24, H * 0.78];
                const part = i / STEPS;
                const [near, far] = [left + (right - left) * 0.25, right - 40];
                const x =
                  p.speed === 0
                    ? (near + far) / 2
                    : p.speed! > 0
                      ? near + (far - near) * part
                      : far - (far - near) * part;
                const way = Math.sign(p.speed!);
                const mid = (top + foot) / 2;
                return (
                  <>
                    <Through
                      x={left}
                      y={top - 30}
                      wide={right - left}
                      tall={foot - top + 60}
                      b={p.field === 0 ? 0 : 0.8}
                    />
                    <rect
                      x={px(left)}
                      y={px(top)}
                      width={px(x - left)}
                      height={px(foot - top)}
                      fill={COLOURS.blue}
                      opacity={0.12}
                    />
                    <path
                      d={`M${px(right)} ${px(top)}H${px(left)}V${px(foot)}H${px(right)}`}
                      fill="none"
                      stroke={INK}
                      strokeWidth={3}
                    />
                    <path
                      d={`M${px(x)} ${px(top - 10)}V${px(foot + 10)}`}
                      stroke={INK}
                      strokeWidth={9}
                      strokeLinecap="round"
                      data-testid="rod"
                    />
                    {share !== 0 && (
                      <path
                        // Clockwise: along the top to the right, down the rod, back, and up on the left.
                        d={`M${px(left)} ${px(top)}H${px(x)}V${px(foot)}H${px(left)}Z`}
                        {...wire}
                        strokeDashoffset={flow(1)}
                      />
                    )}
                    {way !== 0 && (
                      <>
                        <Arrow
                          from={[x + 8 * way, mid - 16]}
                          to={[x + 62 * way, mid - 16]}
                          colour={COLOURS.green}
                          width={4}
                        />
                        <Label x={px(x + 74 * way)} y={px(mid - 11)} colour={COLOURS.green}>
                          v
                        </Label>
                      </>
                    )}
                    {share !== 0 && (
                      <>
                        <Arrow
                          from={[x - 8 * way, mid + 18]}
                          to={[x - 46 * way, mid + 18]}
                          colour={COLOURS.purple}
                          width={4}
                        />
                        <Label x={px(x - 58 * way)} y={px(mid + 23)} colour={COLOURS.purple}>
                          F
                        </Label>
                      </>
                    )}
                    {meter(W, H)}
                  </>
                );
              }}
            </Stage>
          );
        if (p.setup === "change") {
          const field = (k: number) => p.field! + ((p.end_field! - p.field!) * k) / STEPS;
          return (
            <Stage
              label="A coil seen along a magnetic field that changes"
              live={`After ${num(time(read.index))} s the field is ${num(field(read.index))} T, and the voltage is ${reads}.`}
              note="The coil, seen along the field. Crosses: the field points into the page; dots: out of it. They are larger where it is stronger. Orange dashes run with the current."
            >
              {(W, H) => {
                const [cx, cy, size] = [W * 0.4, H / 2, Math.min(H * 0.38, W * 0.26)];
                return (
                  <>
                    <Through
                      x={cx - W * 0.34}
                      y={12}
                      wide={W * 0.68}
                      tall={H - 24}
                      b={field(i) / strongest}
                    />
                    <circle
                      cx={px(cx)}
                      cy={px(cy)}
                      r={px(size)}
                      fill={COLOURS.blue}
                      fillOpacity={0.1}
                      stroke={INK}
                      strokeWidth={8}
                    />
                    {share !== 0 && (
                      <circle
                        cx={px(cx)}
                        cy={px(cy)}
                        r={px(size)}
                        {...wire}
                        // Into the page along the field: clockwise, as seen here.
                        strokeDashoffset={flow(1)}
                      />
                    )}
                    <Label
                      x={px(cx)}
                      y={px(cy + 5)}
                    >{`${p.turns} turn${p.turns === 1 ? "" : "s"}`}</Label>
                    {meter(W, H)}
                  </>
                );
              }}
            </Stage>
          );
        }
        const turn = (4 * Math.PI * i) / STEPS;
        const seen = (4 * Math.PI * read.index) / STEPS;
        return (
          <Stage
            label="A coil turning between the poles of a magnet, seen along its axle"
            live={`The coil is ${Math.round((seen * 180) / Math.PI) % 360}° round. The flux linkage is ${num(near(lines[0]!.y, read.index))} Wb, and the voltage is ${reads}.`}
            note="The coil is seen from its edge, along the axle. Blue lines are the field. The lines that pass through the coil are its flux."
          >
            {(W, H) => {
              const [cx, cy, size] = [
                W * (W < 520 ? 0.37 : 0.4),
                H / 2,
                Math.min(H * 0.36, W * 0.18),
              ];
              const pole = size + 26;
              const block = Math.min(70, W * 0.1);
              const [dx, dy] = [size * Math.sin(turn), size * Math.cos(turn)];
              return (
                <>
                  {p.field! > 0 &&
                    [-0.8, -0.4, 0, 0.4, 0.8].map((k) => (
                      <Arrow
                        key={k}
                        from={[cx - pole + 4, cy + k * size]}
                        to={[cx + pole - 4, cy + k * size]}
                        colour={COLOURS.blue}
                        width={1.5}
                      />
                    ))}
                  {(["N", "S"] as const).map((name, k) => {
                    const x = k === 0 ? cx - pole - block : cx + pole;
                    return (
                      <g key={name}>
                        <rect
                          x={px(x)}
                          y={px(cy - size)}
                          width={px(block)}
                          height={px(2 * size)}
                          fill={k === 0 ? "#dc2626" : COLOURS.blue}
                          opacity={0.75}
                        />
                        <Label x={px(x + block / 2)} y={px(cy + 6)} size={16}>
                          {name}
                        </Label>
                      </g>
                    );
                  })}
                  <path
                    d={`M${px(cx - dx)} ${px(cy - dy)}L${px(cx + dx)} ${px(cy + dy)}`}
                    stroke={INK}
                    strokeWidth={8}
                    strokeLinecap="round"
                    data-testid="coil"
                  />
                  {([1, -1] as const).map((side) => (
                    <circle
                      key={side}
                      cx={px(cx + side * dx)}
                      cy={px(cy + side * dy)}
                      r={8}
                      fill={side === 1 ? COLOURS.orange : SOFT}
                    />
                  ))}
                  <circle cx={px(cx)} cy={px(cy)} r={4} fill={SOFT} />
                  {meter(W, H)}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
