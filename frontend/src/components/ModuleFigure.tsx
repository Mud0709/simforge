/**
 * One small line drawing per IB simulation, for its card. Like `LabFigure`, each curve comes from
 * the topic's own formula with settings picked to look clear at this size. They are pictures, not
 * results, so they are hidden from screen readers.
 */
import type { ReactNode } from "react";

import { axes, curve, dashed, dot, H, LabFigure, line, main, SCATTER, soft, W } from "./LabFigure";

const ink = (x: number, y: number, r = 2.4) => (
  <circle key={`${x},${y}`} className="fig-ink" cx={x} cy={y} r={r} />
);
const band = (d: string) => <path className="fig-band" d={d} />;

/** Demand falls and supply rises at the same rate, so they cross at (62, 28). */
const RATE = 40 / 92;
const demand = (x: number) => 8 + (x - 16) * RATE;
const supply = (x: number) => 48 - (x - 16) * RATE;
/** The line, `up` higher, for as far as it stays inside the drawing. */
const straight = (f: (x: number) => number, up = 0) => {
  const inside = Array.from({ length: 93 }, (_, i) => 16 + i).filter((x) => f(x) - up >= 4);
  const [a, b] = [inside[0]!, inside.at(-1)!];
  return `M${a} ${(f(a) - up).toFixed(1)}L${b} ${(f(b) - up).toFixed(1)}`;
};
/** Supply moved up by 12 crosses demand 6 / RATE further left, 6 higher. */
const TAX = 12;
const TAXED = { x: 62 - TAX / 2 / RATE, y: 28 - TAX / 2 };

/** Error bars for the first graph: a point, and how far it could be out. */
const MEASURED = [[22, 43, 5], [46, 35, 6], [70, 25, 5], [94, 18, 7], [114, 9, 5]] as const; // prettier-ignore

const bell = (u: number) => Math.exp(-(((u - 0.5) / 0.17) ** 2) / 2);
const SLOPE = (Math.atan2(36, 108) * 180) / Math.PI;
const SWING = (28 * Math.PI) / 180;

const fish = (x: number, y: number, kind: string) => (
  <path
    key={`${x},${y}`}
    className={kind}
    pathLength={1}
    d={`M${x - 11} ${y}Q${x} ${y - 11} ${x + 9} ${y}L${x + 16} ${y - 6}V${y + 6}L${x + 9} ${y}Q${x} ${y + 11} ${x - 11} ${y}Z`}
  />
);

const die = (x: number, pips: readonly (readonly [number, number])[], kind: string) => (
  <>
    <rect className={kind} pathLength={1} x={x} y={10} width={36} height={36} rx={7} />
    {pips.map(([i, j]) => ink(x + 18 + 10 * i, 28 + 10 * j, 3.2))}
  </>
);

const FIGURES: Record<string, ReactNode> = {
  "/foundations/physics/kinematics": (
    <>
      {soft(`M8 4V52M8 28H${W - 4}`)}
      {/* The areas under a v-t graph: forwards, then back. */}
      {band("M8 8L62 28H8ZM62 28L116 48V28Z")}
      {main("M8 8L116 48")}
      {dot(62, 28)}
    </>
  ),
  "/foundations/physics/collisions": (
    <>
      {soft(`M4 48H${W - 4}`)}
      <circle className="fig-main" pathLength={1} cx={26} cy={34} r={13} />
      {main("M46 34H62M57 29L62 34L57 39")}
      {dot(104, 39, 8)}
      {main("M88 39H76M81 34L76 39L81 44")}
    </>
  ),
  "/foundations/physics/slope": (
    <>
      {soft("M10 50H118V14Z")}
      <g transform={`translate(66 31.3) rotate(${-SLOPE})`}>
        <rect className="fig-main" pathLength={1} x={-13} y={-18} width={26} height={17} rx={2} />
      </g>
      {dot(63, 21.6, 3)}
      {dashed("M63 21.6V46")}
    </>
  ),
  "/foundations/physics/springs": (
    <>
      {soft(`M8 8V48H${W - 4}`)}
      {main("M8 34H16L20 26L28 42L36 26L44 42L52 26L60 42L64 34H74")}
      <rect className="fig-dot" x={74} y={21} width={26} height={26} rx={3} />
    </>
  ),
  "/foundations/physics/fluid": (
    <>
      {band("M38 16H90V52H38Z")}
      {soft("M38 4V52H90V4")}
      {dot(64, 32, 6)}
      {main("M64 20V8M59 13L64 8L69 13")}
      {soft("M64 43V49")}
    </>
  ),
  "/foundations/physics/energy": (
    <>
      {dashed(`M8 9H${W - 4}`)}
      {main(curve((u) => 9 + 39 * Math.sin(Math.PI * Math.min(1, u * 0.86)) ** 2, 8, 120))}
      {dot(8, 9)}
      {dot(64 + 1, 48, 4)}
    </>
  ),
  "/foundations/physics/gravity": (
    <>
      <circle className="fig-ink" cx={64} cy={28} r={9} />
      <circle className="fig-main" pathLength={1} cx={64} cy={28} r={24} />
      {dot(64 + 24 * Math.cos(-0.7), 28 + 24 * Math.sin(-0.7))}
    </>
  ),
  "/foundations/physics/charges": (
    <>
      {[-52, -26, 0, 26, 52].map((bend) => (
        <path
          key={bend}
          className={bend ? "fig-soft" : "fig-main"}
          pathLength={1}
          d={`M34 28Q64 ${28 + bend} 94 28`}
        />
      ))}
      {dot(34, 28, 7)}
      <circle className="fig-ink" cx={94} cy={28} r={7} />
    </>
  ),
  "/foundations/physics/deflection": (
    <>
      {soft("M30 6H100M30 50H100")}
      {/* A parabola between the plates, then straight on at the slope it left with. */}
      {main(`M4 28H30${curve((u) => 28 + 12 * u * u, 30, 100).replace("M", "L")}L122 47.5`)}
      {dot(122, 47.5)}
    </>
  ),
  "/foundations/economy/fiscal-policy": (
    <>
      {axes}
      {soft("M12 10L74 50")}
      {main("M40 6L108 50")}
      {soft("M10 44H64L104 8")}
      {dot(77.6, 31.8, 3.5)}
    </>
  ),
  "/foundations/economy/market-power": (
    <>
      {axes}
      {soft("M8 8L112 46")}
      {main("M8 8L64 50")}
      {soft("M8 48L112 20")}
      {dot(43.6, 21, 3.5)}
      {ink(43.6, 38.4)}
    </>
  ),
  "/foundations/quant/inverse-normal": (
    <>
      {soft("M4 50H124")}
      {band("M8 50L8 48.8L20 47L32 42L44 31L54 18.5L64 13L74 18.5L84 31V50Z")}
      {main(curve((u) => 50 - 37 * bell(u)))}
      {dashed("M84 50V8")}
      {dot(84, 50, 3.5)}
    </>
  ),
  "/foundations/physics/refraction": (
    <>
      {band("M4 28H124V54H4Z")}
      {dashed("M64 4V52")}
      {main("M30 4L64 28L80 53")}
      {soft("M64 28L98 4")}
    </>
  ),
  "/foundations/physics/greenhouse": (
    <>
      {band("M4 50H124V58H4Z")}
      {soft("M4 26H124")}
      {main("M26 4V48")}
      {soft("M62 48V8")}
      {main("M94 28V48")}
      {dashed("M94 24V6")}
    </>
  ),
  "/foundations/physics/energy-levels": (
    <>
      {soft("M14 8H114")}
      {soft("M14 14H114")}
      {soft("M14 22H114")}
      {soft("M14 52H114")}
      {main("M50 22V50")}
      {dot(50, 52, 3.5)}
      {main("M66 38C69 32 72 32 75 38S81 44 84 38S90 32 93 38")}
    </>
  ),
  "/foundations/physics/gold-foil": (
    <>
      {main("M6 40C50 40 62 36 78 6")}
      {soft("M6 20C50 20 80 16 122 8")}
      {soft("M6 47C56 47 60 47 60 48S56 50 6 51")}
      {dot(70, 47, 4.5)}
    </>
  ),
  "/foundations/physics/fission": (
    <>
      {dot(16, 30, 3)}
      {soft("M20 30H38")}
      {ink(46, 30, 7)}
      {main("M54 26L82 12")}
      {main("M54 34L82 48")}
      {soft("M54 30H78")}
      {dot(88, 10, 3)}
      {dot(88, 50, 3)}
      {ink(110, 12, 5)}
      {ink(110, 48, 5)}
    </>
  ),
  "/foundations/physics/stars": (
    <>
      {axes}
      {band("M10 6C40 14 70 34 112 50V58C70 46 36 26 10 16Z")}
      {soft("M78 12C90 6 104 8 104 14S88 24 80 20Z")}
      {dot(62, 31, 3.5)}
      {ink(28, 48)}
      {ink(38, 51)}
    </>
  ),
  "/foundations/physics/rotation": (
    <>
      {soft("M6 52H122V14Z")}
      {main("M50 24A11 11 0 1 1 49.9 24Z")}
      {main("M50 35L57 27")}
      {dashed("M70 30L96 38M90 33L96 38L88 40")}
    </>
  ),
  "/foundations/physics/relativity": (
    <>
      {soft("M20 4V52H122")}
      {dashed("M20 52L68 4")}
      {main("M20 52L52 4")}
      {soft("M52 4V52")}
      {dot(52, 4, 3.5)}
    </>
  ),
  "/foundations/physics/thermodynamics": (
    <>
      {axes}
      {main("M24 10C30 18 40 22 54 25C66 36 88 44 112 47C92 45 66 42 46 36C36 30 28 20 24 10Z")}
      {band("M24 10C30 18 40 22 54 25C66 36 88 44 112 47C92 45 66 42 46 36C36 30 28 20 24 10Z")}
    </>
  ),
  "/foundations/physics/induction": (
    <>
      {soft("M10 10H118M10 48H118M10 10V48")}
      {main("M74 4V54")}
      {dashed("M82 29H106M99 23L106 29L99 35")}
      {dot(30, 22, 1.8)}
      {dot(52, 22, 1.8)}
      {dot(30, 37, 1.8)}
      {dot(52, 37, 1.8)}
    </>
  ),
  "/foundations/physics/quantum": (
    <>
      {soft("M84 4V54")}
      {band("M84 4H98V54H84Z")}
      {main("M20 8C24 6 26 10 28 14S34 18 36 20S40 24 46 26S52 30 54 32S62 36 80 38")}
      {dashed("M80 40L46 52")}
      {dot(42, 53, 3.5)}
    </>
  ),
  "/foundations/physics/shm": (
    <>
      {soft("M44 5H84")}
      {dashed(`M64 5L${64 - 42 * Math.sin(SWING)} ${5 + 42 * Math.cos(SWING)}`)}
      {dashed(
        `M${64 - 42 * Math.sin(SWING)} ${5 + 42 * Math.cos(SWING)}A42 42 0 0 0 ${64 + 42 * Math.sin(SWING)} ${5 + 42 * Math.cos(SWING)}`,
      )}
      {main(`M64 5L${64 + 42 * Math.sin(SWING)} ${5 + 42 * Math.cos(SWING)}`)}
      {dot(64 + 42 * Math.sin(SWING), 5 + 42 * Math.cos(SWING), 6)}
    </>
  ),
  "/foundations/physics/waves": (
    <>
      {soft(`M4 28H${W - 4}`)}
      {main(curve((u) => 28 - 19 * Math.sin(5 * Math.PI * u), 4, W - 4, 90))}
      {dashed("M64 9V47")}
      {dot(64, 9)}
    </>
  ),
  "/foundations/physics/interference": (
    <>
      {soft(`M4 50H${W - 4}`)}
      {/* Two slits of some width: even fringes under the pattern of one slit. */}
      {main(
        curve(
          (u) => {
            const x = (u - 0.5) * 2 * Math.PI * 0.98;
            return 50 - 44 * Math.cos(3.5 * x) ** 2 * (x ? Math.sin(x) / x : 1) ** 2;
          },
          4,
          W - 4,
          160,
        ),
      )}
    </>
  ),
  "/foundations/physics/standing-waves": (
    <>
      {dashed(curve((u) => 28 + 20 * Math.sin(3 * Math.PI * u), 8, 120, 60))}
      {main(curve((u) => 28 - 20 * Math.sin(3 * Math.PI * u), 8, 120, 60))}
      {[0, 1, 2, 3].map((n) => ink(8 + (112 * n) / 3, 28, 3))}
    </>
  ),
  "/foundations/physics/doppler": (
    <>
      {/* Each ring is centred where the source was when it left; the source moves at 0.6 of the wave. */}
      {[8, 16, 24].map((r) => (
        <circle
          key={r}
          className={r === 16 ? "fig-soft" : "fig-main"}
          pathLength={1}
          cx={74 - 0.6 * r}
          cy={28}
          r={r}
        />
      ))}
      {dot(74, 28)}
      {soft("M92 28H112M107 23L112 28L107 33")}
    </>
  ),
  "/foundations/physics/heating": (
    <>
      {axes}
      {main("M8 48L26 38H48L70 20H104L118 8")}
      {dot(48, 38, 3.5)}
    </>
  ),
  "/foundations/physics/gas-laws": (
    <>
      {axes}
      {soft(curve((u) => 52 - 1150 / (26 + 94 * u), 26, 120))}
      {main(curve((u) => 52 - 560 / (13 + 107 * u), 13, 120))}
      {dot(30, 52 - 560 / 30)}
    </>
  ),
  "/foundations/physics/circuits": (
    <>
      {soft("M34 13H16V44H60M68 44H112V13H94M56 13H72")}
      <rect className="fig-main" pathLength={1} x={34} y={7} width={22} height={12} rx={1} />
      <rect className="fig-main" pathLength={1} x={72} y={7} width={22} height={12} rx={1} />
      {main("M60 35V53M68 39V49")}
    </>
  ),
  "/foundations/physics/resistance": (
    <>
      {axes}
      {soft("M4 52L96 6")}
      {/* A lamp: the current rises by less and less as the wire heats up. */}
      {main(curve((u) => 52 - 38 * Math.tanh(1.7 * u), 4, 118))}
    </>
  ),
  "/foundations/physics/decay": (
    <>
      {axes}
      {dashed("M4 30H36V52M36 41H68V52")}
      {main(curve((u) => 52 - 44 * 0.5 ** (3.56 * u), 4, 118))}
      {dot(36, 30, 3.5)}
      {dot(68, 41, 3.5)}
    </>
  ),
  "/foundations/physics/background": (
    <>
      {axes}
      {dashed(`M4 40H${W - 4}`)}
      {main(curve((u) => 40 - 34 * Math.exp(-4 * u), 4, 120))}
      {(
        [
          [14, 19],
          [26, 21],
          [38, 32],
          [52, 30],
          [66, 40],
          [80, 35],
          [94, 42],
          [108, 37],
        ] as const
      ).map(([x, y]) => ink(x, y))}
      {/* prettier-ignore */}
    </>
  ),
  "/foundations/physics/uncertainty": (
    <>
      {(
        [
          [14, 40, 11],
          [28, 74, 15],
        ] as const
      ).map(([y, x, r]) => (
        <g key={y}>
          {soft(`M${x - r} ${y}H${x + r}M${x - r} ${y - 4}V${y + 4}M${x + r} ${y - 4}V${y + 4}`)}
          {ink(x, y, 3)}
        </g>
      ))}
      {/* prettier-ignore */}
      {main("M38 43H90M38 38V48M90 38V48")}
      {dot(64, 43)}
    </>
  ),
  "/foundations/physics/graphing": (
    <>
      {axes}
      {main("M10 48.5L120 6")}
      {dashed("M10 53L120 2M10 44L120 12")}
      {MEASURED.map(([x, y, e]) => (
        <g key={x}>
          {soft(`M${x} ${y - e}V${y + e}M${x - 3} ${y - e}H${x + 3}M${x - 3} ${y + e}H${x + 3}`)}
          {ink(x, y)}
        </g>
      ))}
    </>
  ),
  "/foundations/economy/market": (
    <>
      {axes}
      {soft(straight(supply))}
      {dashed(straight(demand))}
      {main(straight(demand, TAX))}
      <circle className="fig-ink" cx={62} cy={28} r={3} />
      {dot(62 + TAX / 2 / RATE, 28 - TAX / 2)}
    </>
  ),
  "/foundations/economy/intervention": (
    <>
      {axes}
      {band(`M4 ${TAXED.y}H${TAXED.x}V${TAXED.y + TAX}H4Z`)}
      {soft(straight(demand))}
      {soft(straight(supply))}
      {main(straight(supply, TAX))}
      {dot(TAXED.x, TAXED.y)}
    </>
  ),
  "/foundations/economy/inequality": (
    <>
      {soft("M38 4V52H90V4")}
      {band(`${curve((u) => 52 - 46 * u ** 2.6, 38, 90)}Z`)}
      {soft("M38 52L90 6")}
      {main(curve((u) => 52 - 46 * u ** 2.6, 38, 90))}
    </>
  ),
  "/foundations/economy/externalities": (
    <>
      {axes}
      {/* What is lost: the gap between the two costs, from the best amount to the market's. */}
      {band(`M${TAXED.x} ${TAXED.y}L62 28V${28 - TAX}Z`)}
      {soft(straight(demand))}
      {soft(straight(supply))}
      {main(straight(supply, TAX))}
      {dot(TAXED.x, TAXED.y)}
      <circle className="fig-ink" cx={62} cy={28} r={3} />
    </>
  ),
  "/foundations/economy/ad-as": (
    <>
      {axes}
      {soft(straight(demand))}
      {soft(straight(supply))}
      {main("M62 5V52")}
      {dot(62, 28)}
    </>
  ),
  "/foundations/economy/monetary-policy": (
    <>
      {axes}
      {main("M6 14H36V24H68V36H120")}
      {soft(curve((u) => 46 - 34 / (1 + Math.exp(-9 * (u - 0.6))), 6, 120))}
      {dot(68, 36, 3.5)}
    </>
  ),
  "/foundations/economy/commons": (
    <>
      {fish(34, 16, "fig-main")}
      {fish(82, 22, "fig-dot")}
      {fish(48, 42, "fig-main")}
      {soft(curve((u) => 50 + 2 * Math.sin(10 * Math.PI * u), 74, 118))}
    </>
  ),
  "/foundations/economy/phillips": (
    <>
      {axes}
      {dashed("M52 5V52")}
      {main(curve((u) => 50 - 44 / (1 + 6 * u), 8, 118))}
      {dot(52, 50 - 44 / (1 + (6 * 44) / 110))}
    </>
  ),
  "/foundations/economy/exchange-rate": (
    <>
      {main("M22 20H98M90 12L98 20L90 28")}
      {soft("M106 38H30M38 30L30 38L38 46")}
      {dot(22, 20, 5)}
      <circle className="fig-ink" cx={106} cy={38} r={5} />
    </>
  ),
  "/foundations/economy/trade": (
    <>
      {axes}
      {soft(straight(demand))}
      {soft(straight(supply))}
      {/* The world price is lower: home makes the part up to supply and imports the rest. */}
      {dashed(`M4 40H34.4M89.6 40H${W - 4}`)}
      {main("M34.4 40H89.6")}
      {dot(34.4, 40, 3.5)}
      {dot(89.6, 40, 3.5)}
    </>
  ),
  "/foundations/economy/gdp": (
    <>
      {[14, 20, 18, 27, 34].map((h, i) => (
        <rect
          key={i}
          className="fig-band"
          x={12 + i * 22}
          y={52 - h}
          width={14}
          height={h}
          rx={1}
        />
      ))}
      {soft(`M4 52H${W - 4}`)}
      {main("M19 32L41 25L63 26L85 16L107 8")}
      {dot(107, 8, 3.5)}
    </>
  ),
  "/foundations/quant/descriptive": (
    <>
      {soft("M10 28H34M78 28H100M10 21V35M100 21V35")}
      <rect className="fig-band" x={34} y={14} width={44} height={28} />
      {main("M34 14H78V42H34ZM52 14V42")}
      {dot(118, 28, 3.5)}
    </>
  ),
  "/foundations/quant/correlation": (
    <>
      {axes}
      {main(`M10 ${line(10).toFixed(1)}L118 ${line(118).toFixed(1)}`)}
      {SCATTER.map(([x, y]) => ink(x, y))}
    </>
  ),
  "/foundations/quant/probability": (
    <>
      {soft("M12 28L56 43L104 36M56 43L104 51M56 13L104 20")}
      {main("M12 28L56 13L104 5")}
      {ink(12, 28, 3)}
      {ink(56, 13, 3)}
      {ink(56, 43, 3)}
      {[20, 36, 51].map((y) => ink(104, y, 3))}
      {dot(104, 5)}
    </>
  ),
  "/foundations/quant/expected-value": (
    <>
      {die(
        22,
        [
          [-1, -1],
          [0, 0],
          [1, 1],
        ],
        "fig-main",
      )}
      {die(
        70,
        [
          [-1, -1],
          [1, -1],
          [0, 0],
          [-1, 1],
          [1, 1],
        ],
        "fig-soft",
      )}
      {/* prettier-ignore */}
    </>
  ),
  "/foundations/quant/sampling": (
    <>
      {Array.from({ length: 40 }, (_, i) => {
        const [x, y] = [10 + 12 * (i % 10), 10 + 12 * Math.floor(i / 10)];
        return [3, 12, 17, 25, 30, 38].includes(i) ? (
          <circle key={i} className="fig-dot" cx={x} cy={y} r={4} />
        ) : (
          <circle key={i} className="fig-band" cx={x} cy={y} r={3.2} />
        );
      })}
    </>
  ),
  "/foundations/quant/distributions": (
    <>
      {Array.from({ length: 9 }, (_, i) => {
        const h = 44 * bell((i + 1) / 10);
        return (
          <rect key={i} className="fig-band" x={11 + 12 * i} y={52 - h} width={10} height={h} />
        );
      })}
      {soft(`M4 52H${W - 4}`)}
      {main(curve((u) => 52 - 44 * bell(u)))}
    </>
  ),
  "/physics/oscillator/resonance": (
    <>
      {axes}
      {main(
        curve(
          (u) => {
            const r = 2 * u; // the push's frequency over the natural one
            return 52 - 9.5 / Math.sqrt((1 - r * r) ** 2 + (0.21 * r) ** 2);
          },
          4,
          118,
          120,
        ),
      )}
      {dashed("M61 8V52")}
    </>
  ),
};

/** The drawing on an IB simulation's card. */
export function ModuleFigure({ of }: { of: string }) {
  if (of === "/physics/oscillator") return <LabFigure of="Oscillations" />;
  return (
    <svg className="lab-figure" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {FIGURES[of]}
    </svg>
  );
}
