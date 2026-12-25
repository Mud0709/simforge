/** P28: photons free electrons from a metal, one bounces off an electron, electrons act as waves. */
import { COLOURS } from "@/lib/foundations/kit/build";
import type { KitResponses } from "@/lib/foundations/kit/types";
import { num } from "@/lib/workspace/answers/words";
import { AnimationPlayer } from "../animation/AnimationPlayer";
import { INK, px, SOFT } from "../animation/stage";
import { lightColour } from "./InterferenceScene";
import { evenTimes, Label, Stage } from "./Stage";

type R = KitResponses["physics.foundations.quantum"];
const STEPS = 480;
const TRACKS = [{ t: evenTimes(8, STEPS) }];
/** A short packet of waves along a direction, its middle at (x, y). */
function packet(x: number, y: number, angle: number, wave: number, high = 8) {
  const long = 26;
  return `M${Array.from({ length: 53 }, (_, k) => {
    const s = -long + k;
    const h = high * Math.cos((Math.PI * s) / (2 * long)) * Math.sin((2 * Math.PI * s) / wave);
    const [c, d] = [Math.cos(angle), Math.sin(angle)];
    return `${px(x + s * c - h * d)} ${px(y + s * d + h * c)}`;
  }).join("L")}`;
}

function Light({ run: { parameters: p, result } }: { run: R }) {
  const e = result.photoelectric!;
  const seen = p.wavelength! >= 380 && p.wavelength! <= 750;
  const colour = seen
    ? lightColour(p.wavelength!)
    : p.wavelength! < 380
      ? COLOURS.purple
      : "#b91c1c";
  // More power, more photons: up to 22 are drawn at once.
  const count = p.power === 0 ? 0 : Math.max(1, Math.min(22, Math.round(7 * Math.sqrt(p.power!))));
  const fast = e.emitted ? 0.55 + 0.45 * Math.min(1.6, Math.sqrt(e.max_energy!)) : 0;
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `${num((100 * i) / STEPS, 2)}%`}>
      {({ tau }) => (
        <Stage
          label="Photons hitting a metal plate, and the electrons they set free"
          live={
            count === 0
              ? "The light is off."
              : e.emitted
                ? `Each photon brings ${num(e.photon_energy)} eV. The fastest electrons reach ${num(e.max_speed!)} million m/s.`
                : `Each photon brings ${num(e.photon_energy)} eV, too little to free an electron.`
          }
          note={`${seen ? "" : `This light is ${p.wavelength! < 380 ? "ultraviolet" : "infrared"}, so its colour here is made up. `}Not to scale${count === 0 ? "" : `: the picture shows a few of some ${num(e.photons, 1)} × 10¹⁵ photons a second`}.${e.emitted && count > 0 ? " In reality only a small part of them frees an electron." : ""}`}
        >
          {(W, H) => {
            const plate = W * 0.74;
            const wave = 8 + (16 * p.wavelength!) / 800;
            const slope = 0.42;
            return (
              <>
                <rect
                  x={px(plate)}
                  y={14}
                  width={px(Math.min(60, W * 0.09))}
                  height={H - 28}
                  fill={SOFT}
                  opacity={0.55}
                />
                <Label x={px(plate + Math.min(30, W * 0.045))} y={px(H - 22)} size={12}>
                  metal
                </Label>
                {Array.from({ length: count }, (_, k) => {
                  const cycle = 3;
                  const phase = (((tau + (k * cycle) / count) % cycle) + cycle) % cycle;
                  const spot = H * (0.3 + 0.52 * ((k * 0.618034) % 1));
                  const arrive = 1.4;
                  const run = plate + 30;
                  if (phase < arrive) {
                    const x = -30 + (run - 30) * (phase / arrive);
                    return (
                      <path
                        key={k}
                        d={packet(
                          x,
                          spot - (plate - x) * slope * 0.6,
                          Math.atan(slope * 0.6),
                          wave,
                        )}
                        fill="none"
                        stroke={colour}
                        strokeWidth={2.5}
                        data-testid="photon"
                      />
                    );
                  }
                  if (!e.emitted) return null;
                  // Not every electron is one of the fastest.
                  const pace = fast * (1 - 0.45 * ((k * 0.37) % 1));
                  const gone = (phase - arrive) * pace * plate * 0.75;
                  return (
                    <circle
                      key={k}
                      cx={px(plate - gone)}
                      cy={px(spot + gone * 0.18 * (((k * 0.71) % 1) - 0.3))}
                      r={5}
                      fill={COLOURS.blue}
                      data-testid="electron"
                    />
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

function Bounce({ run: { parameters: p, result } }: { run: R }) {
  const c = result.compton!;
  const [turn, away] = [(p.scattering! * Math.PI) / 180, ((c.electron_angle ?? 0) * Math.PI) / 180];
  const longer = c.new_wavelength / p.xray!;
  // The electron's speed as a share of light's, from its energy and its rest energy of 511 keV.
  const speed = Math.sqrt(1 - 1 / (1 + c.electron_energy / 510.999) ** 2);
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `${num((100 * i) / STEPS, 2)}%`}>
      {({ index: i, read }) => {
        const [part, after] = [i / STEPS, read.index / STEPS > 0.4];
        return (
          <Stage
            label="A photon hits an electron, and both fly off"
            live={
              after
                ? `The photon now has ${num(c.new_wavelength, 4)} pm and ${num(c.energy_after)} keV. The electron got ${num(c.electron_energy)} keV.`
                : `A photon of ${num(p.xray!)} pm and ${num(c.energy_before)} keV comes in.`
            }
            note={`${c.electron_energy > 0 ? `The electron flies off at ${num(100 * speed, 2)}% of the speed of light. ` : ""}The waves are drawn far too large, ${longer > 5 ? `and the new one is really ${num(longer, 2)} times as long as the old` : "but the growth of the wavelength is to scale"}.`}
          >
            {(W, H) => {
              const [cx, cy] = [W * 0.45, H / 2];
              const long = Math.hypot(W, H) * 0.55;
              const gone = Math.max(0, part - 0.4) * 1.67;
              const before = part < 0.4;
              const wave = Math.min(24, 10);
              const reach = Math.min(W * 0.34, H * 0.42);
              const [px1, py1] = [
                cx + long * gone * Math.cos(turn),
                cy - long * gone * Math.sin(turn),
              ];
              const moved =
                long * gone * Math.max(0.12, speed) * (c.electron_angle === null ? 0 : 1);
              return (
                <>
                  <path d={`M0 ${px(cy)}H${W}`} stroke={SOFT} strokeDasharray="3 7" />
                  {!before && (
                    <>
                      <path
                        d={`M${px(cx)} ${px(cy)}L${px(cx + reach * Math.cos(turn))} ${px(cy - reach * Math.sin(turn))}`}
                        stroke={COLOURS.purple}
                        strokeDasharray="4 5"
                      />
                      {c.electron_angle !== null && (
                        <path
                          d={`M${px(cx)} ${px(cy)}L${px(cx + reach * Math.cos(away))} ${px(cy + reach * Math.sin(away))}`}
                          stroke={COLOURS.blue}
                          strokeDasharray="4 5"
                        />
                      )}
                      <Label
                        x={px(cx + (reach + 24) * Math.cos(turn))}
                        y={px(
                          cy -
                            (reach + 14) * Math.sin(turn) +
                            (p.scattering! % 180 === 0 ? -14 : 4),
                        )}
                        colour={COLOURS.purple}
                      >
                        {`${num(p.scattering!)}°`}
                      </Label>
                      {c.electron_angle !== null && (
                        <Label
                          x={px(cx + (reach + 26) * Math.cos(away))}
                          y={px(
                            cy + (reach + 18) * Math.sin(away) + (c.electron_angle === 0 ? -14 : 4),
                          )}
                          colour={COLOURS.blue}
                        >
                          {`${num(c.electron_angle)}°`}
                        </Label>
                      )}
                    </>
                  )}
                  <path
                    d={
                      before
                        ? packet(-30 + (cx + 10) * (part / 0.4), cy, 0, wave, 11)
                        : packet(px1, py1, -turn, wave * Math.min(5, longer), 11)
                    }
                    fill="none"
                    stroke={COLOURS.purple}
                    strokeWidth={2.5}
                    data-testid="photon"
                  />
                  <circle
                    cx={px(cx + moved * Math.cos(away))}
                    cy={px(cy + moved * Math.sin(away))}
                    r={8}
                    fill={COLOURS.blue}
                    data-testid="electron"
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

function Waves({ run: { parameters: p, result } }: { run: R }) {
  const w = result.electrons!;
  const ROWS = 7;
  return (
    <AnimationPlayer tracks={TRACKS} say={(i) => `${num((100 * i) / STEPS, 2)}%`}>
      {({ tau }) => (
        <Stage
          label="Electrons hitting rows of atoms, and the waves that leave them"
          live={`Electrons of ${num(w.speed)} million m/s, with a wavelength of ${num(w.wavelength)} nm. The rows are ${num(p.spacing!)} nm apart.`}
          note={
            w.angle === null
              ? "Each row of atoms sends out waves. Their crests never line up at an angle, because the wavelength is longer than the gap."
              : "Each row of atoms sends out waves, drawn to scale with the gap. Along the orange lines their crests arrive together, and there a detector counts the most."
          }
        >
          {(W, H) => {
            const gap = Math.min(54, W / 10);
            const wave = (w.wavelength / p.spacing!) * gap;
            const floor = H - 34;
            const cx = W / 2;
            const rows = Array.from({ length: ROWS }, (_, k) => cx + (k - (ROWS - 1) / 2) * gap);
            const reach = H - 60;
            const crest = ((tau * 0.7) % 1) * wave;
            const rings = Math.min(14, Math.floor(reach / Math.max(wave, 6)));
            const angle = w.angle === null ? null : (w.angle * Math.PI) / 180;
            // The lines stop where their labels still fit beside them.
            const arm = Math.min(reach, (W / 2 - 50) / Math.max(0.01, Math.sin(angle ?? 0)));
            return (
              <>
                {Array.from({ length: 6 }, (_, k) => (
                  <circle
                    key={k}
                    cx={px(cx + (((k * 0.618) % 1) - 0.5) * gap * 5)}
                    cy={px(((tau * 0.35 + k / 6) % 1) * (floor - 6))}
                    r={3.5}
                    fill={COLOURS.blue}
                  />
                ))}
                {rows.map((x) =>
                  Array.from({ length: rings }, (_, k) => {
                    const r = crest + k * wave;
                    return r > 3 && r < reach ? (
                      <path
                        key={`${x}-${k}`}
                        d={`M${px(x - r)} ${floor}A${px(r)} ${px(r)} 0 0 1 ${px(x + r)} ${floor}`}
                        fill="none"
                        stroke={COLOURS.blue}
                        strokeWidth={1.2}
                        opacity={px(0.42 * (1 - r / reach))}
                      />
                    ) : null;
                  }),
                )}
                {angle !== null &&
                  ([-1, 1] as const).map((side) => (
                    <g key={side}>
                      <path
                        d={`M${px(cx)} ${floor}l${px(side * arm * Math.sin(angle))} ${px(-arm * Math.cos(angle))}`}
                        stroke={COLOURS.orange}
                        strokeWidth={4}
                        data-testid="maximum"
                      />
                      <Label
                        x={px(cx + side * (arm * Math.sin(angle) + 20))}
                        y={px(Math.max(18, floor - arm * Math.cos(angle)))}
                        colour={COLOURS.orange}
                      >
                        {`${num(w.angle!)}°`}
                      </Label>
                    </g>
                  ))}
                {rows.map((x) => (
                  <circle key={x} cx={px(x)} cy={floor + 8} r={9} fill={SOFT} stroke={INK} />
                ))}
              </>
            );
          }}
        </Stage>
      )}
    </AnimationPlayer>
  );
}

export function QuantumScene({ run }: { run: R }) {
  const { photoelectric, compton } = run.result;
  return photoelectric ? <Light run={run} /> : compton ? <Bounce run={run} /> : <Waves run={run} />;
}
