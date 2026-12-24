"use client";

import { useState } from "react";

import { type ImpulseInputs, Nk3ImpulsePanel } from "./Nk3ImpulsePanel";
import { type MonteCarloInputs, Nk3MonteCarloPanel } from "./Nk3MonteCarloPanel";
import { useNk3Parameters } from "./Nk3Parameters";
import { type SchoolsInputs, Nk3SchoolsPanel } from "./Nk3SchoolsPanel";
import { Nk3SensitivityPanel, type SensitivityInputs } from "./Nk3SensitivityPanel";
import { ReopenedNote } from "./ReopenedNote";
import { useReopenedRun } from "./useReopenedRun";

const IRF_MODELS = ["economy.nk3.impulse_responses"] as const;
const SCHOOLS_MODELS = ["economy.nk3.schools"] as const;
const MC_MODELS = ["economy.nk3.monte_carlo"] as const;
const SENS_MODELS = ["economy.nk3.sensitivity"] as const;

const text = (v: number | null) => (v == null ? "" : String(v));

/** A reopened run's inputs; the key remounts the panel with them. */
function useInitial<T>() {
  const [state, setState] = useState<{ key: number; inputs?: T }>({ key: 0 });
  return [state, (inputs: T) => setState((p) => ({ key: p.key + 1, inputs }))] as const;
}

/** One shock, traced period by period (roadmap 3.4). */
export function Nk3ImpulseLab() {
  const nk = useNk3Parameters();
  const [initial, setInitial] = useInitial<ImpulseInputs>();
  const reopened = useReopenedRun(IRF_MODELS, (run) => {
    const irf = run.inputs as {
      parameters: Record<string, number>;
      preset: string;
      persistence: number | null;
      horizon: number;
    };
    nk.load(irf.parameters);
    setInitial({
      preset: irf.preset,
      persistence: text(irf.persistence),
      horizon: String(irf.horizon),
    });
  });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="irf-reopened" />
      <Nk3ImpulsePanel
        key={initial.key}
        initial={initial.inputs}
        parameters={nk.parameters}
        settings={nk.settings}
        economy={nk.asText}
      />
    </>
  );
}

/** One shock under three assumption sets (roadmap 3.5). */
export function Nk3SchoolsLab() {
  const [initial, setInitial] = useInitial<SchoolsInputs>();
  const reopened = useReopenedRun(SCHOOLS_MODELS, (run) => {
    const sc = run.inputs as { preset: string; persistence: number | null; horizon: number };
    setInitial({
      preset: sc.preset,
      persistence: text(sc.persistence),
      horizon: String(sc.horizon),
    });
  });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="schools-reopened" />
      <Nk3SchoolsPanel key={initial.key} initial={initial.inputs} />
    </>
  );
}

/** Random shocks every period, many times over (roadmap 3.6). */
export function Nk3MonteCarloLab() {
  const nk = useNk3Parameters();
  const [initial, setInitial] = useInitial<MonteCarloInputs>();
  const reopened = useReopenedRun(MC_MODELS, (run) => {
    const mc = run.inputs as {
      parameters: Record<string, number>;
      shocks: { kind: string; persistence: number; sigma: number }[];
      horizon: number;
      n_paths: number;
      seed: number;
    };
    nk.load(mc.parameters);
    setInitial({
      shocks: mc.shocks.map((s) => ({
        kind: s.kind,
        persistence: String(s.persistence),
        sigma: String(s.sigma),
      })),
      horizon: String(mc.horizon),
      n_paths: String(mc.n_paths),
      seed: String(mc.seed),
    });
  });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="mc-reopened" />
      <Nk3MonteCarloPanel
        key={initial.key}
        initial={initial.inputs}
        parameters={nk.parameters}
        settings={nk.settings}
        economy={nk.asText}
      />
    </>
  );
}

/** Which parameter matters most for one outcome (roadmap 3.7). */
export function Nk3SensitivityLab() {
  const nk = useNk3Parameters();
  const [initial, setInitial] = useInitial<SensitivityInputs>();
  const reopened = useReopenedRun(SENS_MODELS, (run) => {
    const sn = run.inputs as {
      parameters: Record<string, number>;
      outcome: string;
      preset: string;
      persistence: number | null;
      horizon: number;
      delta: number;
      sweep_parameter: string;
      lower: number;
      upper: number;
      n_points: number;
    };
    nk.load(sn.parameters);
    setInitial({
      outcome: sn.outcome,
      preset: sn.preset,
      persistence: text(sn.persistence),
      horizon: String(sn.horizon),
      delta: String(sn.delta),
      sweep_parameter: sn.sweep_parameter,
      lower: String(sn.lower),
      upper: String(sn.upper),
      n_points: String(sn.n_points),
    });
  });
  return (
    <>
      <ReopenedNote reopened={reopened} testId="sens-reopened" />
      <Nk3SensitivityPanel
        key={initial.key}
        initial={initial.inputs}
        parameters={nk.parameters}
        settings={nk.settings}
        economy={nk.asText}
      />
    </>
  );
}
