/** P6: wavefronts leaving a source, to scale; or, for light, where the line lands in the spectrum. */
import { useMemo } from "react";

import { COLOURS, whole } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { count } from "@/lib/workspace/answers/words";
import { clockText, widestClock } from "@/lib/animation/steady";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { Reading } from "../animation/SceneNote";
import { INK, SOFT, px } from "../animation/stage";
import { Label, Stage, evenTimes } from "./Stage";

type R = KitResponses["physics.foundations.doppler"];

/** Waves sent while the picture runs. */
const SENT = 10;

/**
 * Where the source and the listener are, k periods after the start, in wavelengths: the same
 * picture at every pitch. `gap` is the distance between waves in front of the listener.
 */
export function positions(p: R["parameters"]) {
  const speed = p.speed! / p.wave_speed!;
  const travel = SENT * speed;
  const closer = p.direction === "towards";
  const sourceMoves = p.case === "source";
  // The two start with room for the motion, at least five wavelengths apart, and with a wave just
  // reaching the listener. So the waves they meet are the ones that cross them in the picture.
  const gap = !sourceMoves ? 1 : closer ? 1 - speed : 1 + speed;
  const room = sourceMoves && !closer ? travel : 0;
  const far = room + gap * Math.ceil((5 + (closer ? travel : 0)) / gap - 1e-9);
  const right = sourceMoves || closer ? far : far + travel;
  const span = right + 4.4;
  const sourceAt = (k: number) => (!sourceMoves ? 0 : closer ? k * speed : travel - k * speed);
  const earAt = (k: number) => (sourceMoves ? far : closer ? far - k * speed : far + k * speed);
  return { gap, span, sourceAt, earAt };
}

function SoundScene({ run }: { run: R }) {
  const { parameters: p, result: r } = run;
  const period = 1 / p.frequency!;
  const length = p.wave_speed! * period;
  const tracks = useMemo(() => [{ t: evenTimes(SENT * period, 500) }], [period]);
  const { gap, span, sourceAt, earAt } = positions(p);

  return (
    <AnimationPlayer tracks={tracks}>
      {({ tau, read }) => {
        const n = tau / period;
        const said = read.tau / period;
        const heardBy = (n: number) =>
          Math.floor((r.received_frequency / r.sent_frequency) * n + 1e-9);
        const heard = heardBy(said);
        const sent = Math.floor(said + 1e-9);
        // Ahead of a fast source the waves fall behind it only slowly, so older ones still show.
        const oldest = Math.ceil(n - (span + 4) / Math.min(1, gap));
        const step = Math.ceil((n - oldest) / 200);
        return (
          <Stage
            label="Sound waves spreading from a source to a listener"
            live={
              <>
                In{" "}
                <Reading widest={widestClock(tracks[0]!.t)}>
                  {clockText(read.tau, SENT * period)}
                </Reading>{" "}
                the source has sent{" "}
                <Reading widest={`${SENT} waves`}>{count(sent, "wave")}</Reading> and the listener
                has met <Reading widest={String(heardBy(SENT))}>{String(heard)}</Reading>.
              </>
            }
            note={`Distances are to scale; one gap is ${whole(length)} m when nothing moves.${step > 1 ? ` Only one wave in ${step} is drawn.` : ""}`}
          >
            {(W, H) => {
              const scale = (W - 60) / span;
              const mid = H / 2;
              const toX = (v: number) => px(34 + (v + 2) * scale);
              const fronts = [];
              for (let k = Math.ceil(oldest / step) * step; k <= n; k += step) {
                const radius = (n - k) * scale;
                const from = toX(sourceAt(k));
                // A circle wider than the whole picture passes outside it.
                const corner = Math.hypot(Math.max(from, W - from), mid);
                if (radius > 1 && radius < corner)
                  fronts.push(
                    <circle
                      key={k}
                      cx={from}
                      cy={mid}
                      r={px(radius)}
                      fill="none"
                      stroke={k >= 0 ? COLOURS.blue : SOFT}
                      strokeWidth={k >= 0 ? 2.5 : 1.5}
                      strokeOpacity={k >= 0 ? 0.9 : 0.5}
                    />,
                  );
              }
              return (
                <>
                  <g data-testid="wavefronts">{fronts}</g>
                  <circle cx={toX(sourceAt(n))} cy={mid} r={10} fill="#e4570f" />
                  <Label x={Math.max(34, toX(sourceAt(n)))} y={mid + 30}>
                    Source
                  </Label>
                  <circle cx={toX(earAt(n))} cy={mid} r={10} fill={COLOURS.purple} />
                  <Label x={toX(earAt(n))} y={mid + 30}>
                    Listener
                  </Label>
                  <Label x={14} y={22} anchor="start" colour="#e4570f">
                    Sent: {sent}
                  </Label>
                  <Label x={W - 14} y={22} anchor="end" colour={COLOURS.purple}>
                    Met: {heard}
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

/** Roughly the colour of light of each wavelength, in nm. */
const SPECTRUM: readonly [number, string][] = [
  [380, "#7a2be2"],
  [440, "#2a2aff"],
  [490, "#00b7eb"],
  [530, "#1fbf3a"],
  [580, "#ffe100"],
  [620, "#ff7a00"],
  [700, "#d40000"],
  [750, "#a80000"],
];

function LightScene({ run }: { run: R }) {
  const { sent_wavelength: sent, received_wavelength: received } = run.result;
  // Show the visible colours, and further out when a line lands there.
  const low = Math.min(380, sent * 0.95, received * 0.95);
  const high = Math.max(750, sent * 1.05, received * 1.05);
  const visible = (v: number) => v >= 380 && v <= 750;
  const outside = [sent, received].filter((v) => !visible(v)).length;
  return (
    <Stage
      label="Spectrum with the light sent and the light received"
      note={
        outside > 0
          ? "The grey part is light that eyes cannot see. The colours are approximate."
          : sent === received
            ? "The line stays where it is. The colours are approximate."
            : "The line has moved along the spectrum. The colours are approximate."
      }
    >
      {(W, H) => {
        const toX = (v: number) => px(24 + ((v - low) / (high - low)) * (W - 48));
        const [top, tall] = [H * 0.36, H * 0.28];
        return (
          <>
            <defs>
              <linearGradient id="spectrum">
                {SPECTRUM.map(([nm, colour]) => (
                  <stop key={nm} offset={(nm - 380) / 370} stopColor={colour} />
                ))}
              </linearGradient>
            </defs>
            <rect x={24} y={top} width={W - 48} height={tall} fill={SOFT} opacity={0.4} />
            <rect
              x={toX(380)}
              y={top}
              width={toX(750) - toX(380)}
              height={tall}
              fill="url(#spectrum)"
            />
            <path
              d={`M${toX(sent)} ${top - 14}v${tall + 14}`}
              stroke={INK}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
            <path d={`M${toX(received)} ${top}v${tall + 14}`} stroke={INK} strokeWidth={4} />
            <Label x={Math.min(W - 80, Math.max(80, toX(sent)))} y={top - 24}>
              Sent {whole(sent, 4)} nm
            </Label>
            <Label x={Math.min(W - 90, Math.max(90, toX(received)))} y={top + tall + 34}>
              Received {whole(received, 4)} nm
            </Label>
          </>
        );
      }}
    </Stage>
  );
}

export function DopplerScene({ run }: { run: R }) {
  return run.parameters.case === "light" ? <LightScene run={run} /> : <SoundScene run={run} />;
}
