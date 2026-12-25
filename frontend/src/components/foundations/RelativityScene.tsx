/** P25: the same journey twice, as seen from outside and as seen by the traveller. */
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { px } from "../animation/stage";
import { evenTimes, Stage } from "./Stage";

type R = KitResponses["physics.foundations.relativity"];
const STEPS = 420;
const TRACKS = [{ t: evenTimes(9, STEPS) }];
const [SKY, FAINT, PALE] = ["#0b1020", "#5b6b8c", "#e8edf7"];

function Text({
  x,
  y,
  children,
  anchor = "middle",
  colour = PALE,
  size = 12,
}: {
  x: number;
  y: number;
  children: string;
  anchor?: "start" | "middle" | "end";
  colour?: string;
  size?: number;
}) {
  return (
    <text x={px(x)} y={px(y)} textAnchor={anchor} fontSize={size} fontWeight={600} fill={colour}>
      {children}
    </text>
  );
}

/** Something round, squashed along its motion. */
const Place = ({
  x,
  y,
  squash,
  colour,
}: {
  x: number;
  y: number;
  squash: number;
  colour: string;
}) => <ellipse cx={px(x)} cy={px(y)} rx={px(15 * squash)} ry={15} fill={colour} />;

function Traveller({
  x,
  y,
  squash,
  muon,
}: {
  x: number;
  y: number;
  squash: number;
  muon: boolean;
}) {
  if (muon)
    return (
      <ellipse
        cx={px(x)}
        cy={px(y)}
        rx={px(8 * squash)}
        ry={8}
        fill="#fb923c"
        data-testid="traveller"
      />
    );
  return (
    <path
      transform={`translate(${px(x)} ${px(y)}) scale(${px(squash)} 1)`}
      d="M26 0C16 -9 0 -10 -20 -9L-27 -15V15L-20 9C0 10 16 9 26 0Z"
      fill="#fb923c"
      data-testid="traveller"
    />
  );
}

export function RelativityScene({ run: { parameters: p, result: r } }: { run: R }) {
  const muon = p.journey === "muon";
  const unit = muon ? "µs" : "years";
  const [here, there] = muon ? ["Forms here", "Ground"] : ["Earth", "Star"];
  const who = muon ? "the muon" : "the ship";
  const time = (t: number) => `${num(t)} ${unit}`;
  const squash = 1 / r.gamma;
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => time((r.time_outside * i) / STEPS)}>
      {({ index: i, read }) => {
        const [part, told] = [i / STEPS, read.index / STEPS];
        return (
          <Stage
            label={`The journey seen from outside, and seen by ${who}`}
            live={`When ${time(told * r.time_outside)} have passed ${muon ? "on the ground" : "on Earth"}, ${time(told * r.time_inside)} have passed for ${who}.`}
            note={`Both views have the same scale, and whatever moves is shorter along its way. The yellow dot is light that started together with ${who}. By the clock in each view it has the same speed: that clock runs slower below.`}
          >
            {(W, H) => {
              const [left, right] = [W < 520 ? 44 : 74, W - (W < 520 ? 44 : 74)];
              const wide = right - left;
              const way = Math.min(wide, (wide * r.gamma) / 2);
              const inner = way * squash;
              const [top, low] = [H * 0.29, H * 0.79];
              // Outside: the places rest. Inside: the traveller rests in the middle.
              const start = left + (wide - way) / 2;
              const mid = W / 2;
              const moved = part * inner;
              const beam = [start + (part * way) / p.speed!, mid + moved / p.speed!] as const;
              return (
                <>
                  <rect width={W} height={H} fill={SKY} />
                  <path d={`M0 ${px(H / 2)}H${W}`} stroke={FAINT} strokeWidth={1} />
                  <Text x={14} y={22} anchor="start" size={13}>
                    {muon ? "Seen from the ground" : "Seen from Earth"}
                  </Text>
                  <Text x={W - 14} y={22} anchor="end" size={13} colour="#93c5fd">
                    {`Clock here: ${time(told * r.time_outside)}`}
                  </Text>
                  <Text x={14} y={H / 2 + 22} anchor="start" size={13}>
                    {`Seen by ${who}`}
                  </Text>
                  <Text x={W - 14} y={H / 2 + 22} anchor="end" size={13} colour="#fdba74">
                    {`Clock here: ${time(told * r.time_inside)}`}
                  </Text>
                  <path
                    d={`M${px(start)} ${px(top)}h${px(way)}`}
                    stroke={FAINT}
                    strokeDasharray="3 6"
                  />
                  <Place x={start} y={top} squash={1} colour="#60a5fa" />
                  <Place x={start + way} y={top} squash={1} colour={muon ? "#4ade80" : "#fde68a"} />
                  <Text x={start} y={top + 34}>
                    {here}
                  </Text>
                  <Text x={start + way} y={top + 34}>
                    {there}
                  </Text>
                  <Text x={start + way / 2} y={top + 34} colour="#aab6cf">
                    {`${num(r.distance_outside)} ${muon ? "km" : "light years"}`}
                  </Text>
                  <Traveller x={start + part * way} y={top} squash={squash} muon={muon} />
                  {beam[0] < W && (
                    <circle cx={px(beam[0])} cy={px(top - 22)} r={4} fill="#facc15" />
                  )}
                  <path
                    d={`M${px(mid - moved)} ${px(low)}h${px(inner)}`}
                    stroke={FAINT}
                    strokeDasharray="3 6"
                  />
                  <Place x={mid - moved} y={low} squash={squash} colour="#60a5fa" />
                  <Place
                    x={mid - moved + inner}
                    y={low}
                    squash={squash}
                    colour={muon ? "#4ade80" : "#fde68a"}
                  />
                  {inner > 90 && (
                    <>
                      <Text x={mid - moved} y={low + 34}>
                        {here}
                      </Text>
                      <Text x={mid - moved + inner} y={low + 34}>
                        {there}
                      </Text>
                    </>
                  )}
                  <Text
                    x={mid - moved + inner / 2}
                    y={low + (inner > 200 ? 34 : 50)}
                    colour="#aab6cf"
                  >
                    {`${num(r.distance_inside)} ${muon ? "km" : "light years"}`}
                  </Text>
                  <Traveller x={mid} y={low} squash={1} muon={muon} />
                  {beam[1] < W && (
                    <circle cx={px(beam[1])} cy={px(low - 22)} r={4} fill="#facc15" />
                  )}
                </>
              );
            }}
          </Stage>
        );
      }}
    </AnimationPlayer>
  );
}
