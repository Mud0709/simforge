/** P14: charge drifting through a wire, or a sensor and a resistor sharing the supply's voltage. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import { ohms, sized } from "@/lib/foundations/kit/size";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.resistance"];
const LAPS = 6;

export function ResistanceScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const tracks = useMemo(() => [{ t: evenTimes(LAPS, 360) }], []);
  const wire = p.kind === "wire";
  const sensor = p.kind === "thermistor" ? "Thermistor" : "LDR";
  const volts = (v: number) => `${whole(v)} V`;
  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau }) => (
        <Stage
          label={
            wire
              ? "Charge moving around a circuit with a cell and a wire"
              : `A ${sensor} and a resistor in series, sharing the voltage of a cell`
          }
          note={
            wire
              ? "The dots show the direction of the current, not its speed. Electrons go the other way. The wire's thickness is only drawn as thin, medium or thick."
              : "The dots show the direction of the current, not its speed. Electrons go the other way. The bar shows how the two share the voltage, to scale."
          }
        >
          {(W, H) => {
            // On a phone the labels and the bar need the room more than the wires do.
            const [left, right] = [Math.max(36, W * 0.14), W * (W < 480 && !wire ? 0.52 : 0.62)];
            const [top, bottom] = [40, H - 40];
            const loop = 2 * (right - left + bottom - top);
            /** A place `s` along the loop, clockwise from the top left. */
            const at = (s: number) => {
              const [w, h] = [right - left, bottom - top];
              if (s < w) return [left + s, top];
              if (s < w + h) return [right, top + s - w];
              if (s < 2 * w + h) return [right - (s - w - h), bottom];
              return [left, bottom - (s - 2 * w - h)];
            };
            const n = 28;
            const charges = Array.from({ length: n }, (_, k) =>
              at((((k + tau * 2) / n) % 1) * loop),
            );
            const mid = (top + bottom) / 2;
            const thick = p.diameter! < 0.3 ? 5 : p.diameter! < 1 ? 11 : 20;
            const parts = [
              {
                name: sensor,
                y: top + (mid - top) / 2,
                size: sized(r.resistance, ohms),
                v: r.sensor_voltage ?? 0,
                colour: COLOURS.orange,
                metered: p.measure === "sensor",
              },
              {
                name: "Resistor",
                y: mid + (bottom - mid) / 2,
                size: sized(p.fixed_resistance!, ohms),
                v: r.fixed_voltage ?? 0,
                colour: COLOURS.blue,
                metered: p.measure === "fixed",
              },
            ];
            const box = Math.min(56, (mid - top) * 0.6);
            const bar = { x: Math.min(W * 0.85, W - 82), y: 34, tall: H - 74 };
            let from = bar.y;
            return (
              <>
                <rect
                  x={left}
                  y={top}
                  width={right - left}
                  height={bottom - top}
                  fill="none"
                  stroke={INK}
                  strokeWidth={2.5}
                />
                {wire && (
                  <path
                    d={`M${right} ${top + 24}V${bottom - 24}`}
                    stroke={COLOURS.orange}
                    strokeWidth={thick}
                    data-testid="wire"
                  />
                )}
                <rect x={left - 20} y={mid - 8} width={40} height={16} fill="var(--field)" />
                <path d={`M${left - 20} ${mid - 8}h40`} stroke={INK} strokeWidth={3} />
                <path d={`M${left - 10} ${mid + 8}h20`} stroke={INK} strokeWidth={6} />
                {charges.map(([x, y], k) => (
                  <circle key={k} cx={px(x!)} cy={px(y!)} r={4} fill={COLOURS.green} />
                ))}
                {!wire &&
                  parts.map((part) => (
                    <g key={part.name}>
                      <rect
                        x={right - 13}
                        y={px(part.y - box / 2)}
                        width={26}
                        height={px(box)}
                        fill="var(--field)"
                        stroke={part.colour}
                        strokeWidth={4}
                      />
                      {part.metered && (
                        <g>
                          <path
                            d={`M${right} ${px(part.y - box / 2 - 7)}h-62v${px(box + 14)}h62`}
                            fill="none"
                            stroke={SOFT}
                            strokeWidth={2}
                          />
                          <circle
                            cx={right - 62}
                            cy={px(part.y)}
                            r={15}
                            fill="var(--field)"
                            stroke={INK}
                            strokeWidth={2.5}
                          />
                          <Label x={right - 62} y={px(part.y + 5)}>
                            V
                          </Label>
                        </g>
                      )}
                      <Label x={right + 22} y={px(part.y - 2)} anchor="start" size={12}>
                        {part.name}
                      </Label>
                      <Label x={right + 22} y={px(part.y + 14)} anchor="start" size={12}>
                        {part.size}
                      </Label>
                    </g>
                  ))}
                <Label x={left + 28} y={mid + 5} anchor="start">
                  {volts(p.voltage!)}
                </Label>
                {wire && (
                  <>
                    <Label x={right + 24} y={mid - 6} anchor="start">
                      {`${whole(p.length!)} m long`}
                    </Label>
                    <Label x={right + 24} y={mid + 14} anchor="start">
                      {sized(r.resistance, ohms)}
                    </Label>
                  </>
                )}
                {!wire &&
                  parts.map((part) => {
                    const tall = (part.v / p.voltage!) * bar.tall;
                    const y = from;
                    from += tall;
                    return (
                      <g key={part.name}>
                        <rect x={bar.x} y={px(y)} width={34} height={px(tall)} fill={part.colour} />
                        {tall > 16 && (
                          <Label x={bar.x + 40} y={px(y + tall / 2 + 5)} anchor="start" size={12}>
                            {volts(part.v)}
                          </Label>
                        )}
                      </g>
                    );
                  })}
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}
