"use client";

import { useContext } from "react";

import { persistenceFor } from "@/lib/economy/costPush";
import { NK3_DEFAULT_SHOCK } from "@/lib/economy/nk3Fields";
import { formatSig } from "@/lib/format";
import { sliderAt } from "@/lib/workspace/slider";
import { Setting } from "./Setting";
import type { ShockValues } from "./ShockListEditor";
import { Asked } from "./asked";

/** What can happen to the economy, in plain words: the shock's kind and its sign. */
const EVENTS = [
  ["People spend more", "demand", 1],
  ["People spend less", "demand", -1],
  ["The government spends more", "fiscal", 1],
  ["Firms' costs jump", "cost_push", 1],
  ["The bank raises rates by surprise", "monetary", 1],
] as const;
/** An option's value: the shock's kind, as a lesson names it, and "-less" when the sign is turned round. */
const idOf = ([, kind, sign]: (typeof EVENTS)[number]) => (sign < 0 ? `${kind}-less` : kind);
const OWN = "own";

/** Gentle to tough. Past 2 the starting economy never settles, so the slider stops before it. */
const TOUGH = { min: 0.1, max: 1.9, step: 0.1 };

/**
 * The New Keynesian page's first two settings: one event and how the bank reacts. They change the
 * same shock and the same φ_π as the full list of settings under them.
 */
export function Nk3Simple({
  shocks,
  onShocks,
  phiPi,
  onPhiPi,
  settles,
}: {
  shocks: readonly ShockValues[];
  onShocks: (next: ShockValues[]) => void;
  phiPi: string;
  onPhiPi: (v: string) => void;
  /** False when the settings are outside the stable region. */
  settles: boolean;
}) {
  const [first] = shocks;
  const size = Number(first?.size);
  const at =
    shocks.length === 1
      ? EVENTS.find(([, kind, sign]) => kind === first!.kind && Math.sign(size) === sign)
      : undefined;
  const pick = (id: string) => {
    const event = EVENTS.find((e) => idOf(e) === id);
    if (!event) return;
    const [, kind, sign] = event;
    const from = first ?? NK3_DEFAULT_SHOCK;
    onShocks([
      {
        ...from,
        kind,
        size: String(sign * (Math.abs(Number(from.size)) || 1)),
        persistence: persistenceFor(kind, from.persistence),
      },
    ]);
  };
  const asked = useContext(Asked) === "phi_pi";
  const tough = Number(phiPi);
  const typed = phiPi.trim() !== "" && Number.isFinite(tough);
  const slid = typed ? Math.min(TOUGH.max, Math.max(TOUGH.min, tough)) : TOUGH.min;
  return (
    <>
      <Setting name="shock1-kind" plain="One thing that hits the economy.">
        <label htmlFor="nk3-event">What happens?</label>
        <select id="nk3-event" value={at ? idOf(at) : OWN} onChange={(e) => pick(e.target.value)}>
          {EVENTS.map((e) => (
            <option key={idOf(e)} value={idOf(e)}>
              {e[0]}
            </option>
          ))}
          {!at && <option value={OWN}>Your own, set below</option>}
        </select>
      </Setting>
      <div className={asked ? "field tough asked" : "field tough"}>
        <label htmlFor="nk3-tough">How tough is the bank on inflation?</label>
        <input
          id="nk3-tough"
          type="range"
          {...TOUGH}
          value={slid}
          style={sliderAt(slid, TOUGH.min, TOUGH.max)}
          aria-describedby="nk3-tough-means"
          onChange={(e) => onPhiPi(e.target.value)}
        />
        <p className="tough-ends" aria-hidden="true">
          <span>Gentle</span>
          <span>Tough</span>
        </p>
        <p className="note" id="nk3-tough-means">
          {typed &&
            `When inflation is 1 point above target, the bank raises the real interest rate by ${formatSig(tough)} ${tough === 1 ? "point" : "points"}.`}
          {!settles &&
            " With these settings the swings never die down, so the page won't run them."}
        </p>
      </div>
    </>
  );
}
