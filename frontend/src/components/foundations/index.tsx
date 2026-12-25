/** The moving picture of each IB Foundations module that has one. */
import type { ReactNode } from "react";

import type { KitId, KitResponses } from "@/lib/foundations/kit/types";
import { CircuitScene } from "./CircuitScene";
import { DopplerScene } from "./DopplerScene";
import { DistributionScene } from "./DistributionScene";
import { EnergyScene } from "./EnergyScene";
import { GasBoxScene } from "./GasBoxScene";
import { HeatingScene } from "./HeatingScene";
import { InterferenceScene } from "./InterferenceScene";
import { LeastSquaresScene } from "./LeastSquaresScene";
import { PeopleScene } from "./PeopleScene";
import { SlopeScene } from "./SlopeScene";
import { StandingWaveScene } from "./StandingWaveScene";
import { SpringScene } from "./SpringScene";
import { FluidScene } from "./FluidScene";
import { ResistanceScene } from "./ResistanceScene";
import { NucleiScene } from "./NucleiScene";
import { CommonsScene } from "./CommonsScene";
import { WheelScene } from "./WheelScene";
import { SchoolScene } from "./SchoolScene";
import { ChargesScene } from "./ChargesScene";
import { PlatesScene } from "./PlatesScene";
import { RoundsScene } from "./RoundsScene";
import { FirmScene } from "./FirmScene";
import { ShareScene } from "./ShareScene";
import { RefractionScene } from "./RefractionScene";
import { GreenhouseScene } from "./GreenhouseScene";
import { LevelsScene } from "./LevelsScene";
import { FoilScene } from "./FoilScene";
import { ReactorScene } from "./ReactorScene";
import { StarScene } from "./StarScene";
import { RotationScene } from "./RotationScene";
import { RelativityScene } from "./RelativityScene";
import { EngineScene } from "./EngineScene";
import { InductionScene } from "./InductionScene";
import { QuantumScene } from "./QuantumScene";
import { WaveScene } from "./WaveScene";

type Scenes = { [K in KitId]?: (run: KitResponses[K]) => ReactNode };

/** Keyed by the run, so a new run starts its picture again. */
export const SCENES: Scenes = {
  "physics.foundations.slope": (run) => <SlopeScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.energy": (run) => <EnergyScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.standing_waves": (run) => (
    <StandingWaveScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.doppler": (run) => <DopplerScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.heating": (run) => <HeatingScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.gas_laws": (run) => <GasBoxScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.circuits": (run) => <CircuitScene key={run.metadata.run_id} run={run} />,
  "quant.foundations.regression": (run) => (
    <LeastSquaresScene key={run.metadata.run_id} run={run} />
  ),
  "quant.foundations.distributions": (run) => (
    <DistributionScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.springs": (run) => <SpringScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.fluid": (run) => <FluidScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.resistance": (run) => (
    <ResistanceScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.background": (run) => <NucleiScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.waves": (run) => <WaveScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.interference": (run) => (
    <InterferenceScene key={run.metadata.run_id} run={run} />
  ),
  "economy.foundations.commons": (run) => <CommonsScene key={run.metadata.run_id} run={run} />,
  "quant.foundations.expected_value": (run) => <WheelScene key={run.metadata.run_id} run={run} />,
  "quant.foundations.sampling": (run) => <SchoolScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.charges": (run) => <ChargesScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.deflection": (run) => <PlatesScene key={run.metadata.run_id} run={run} />,
  "economy.foundations.fiscal_policy": (run) => <RoundsScene key={run.metadata.run_id} run={run} />,
  "economy.foundations.market_power": (run) => <FirmScene key={run.metadata.run_id} run={run} />,
  "quant.foundations.inverse_normal": (run) => <ShareScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.refraction": (run) => (
    <RefractionScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.greenhouse": (run) => (
    <GreenhouseScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.levels": (run) => <LevelsScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.gold_foil": (run) => <FoilScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.fission": (run) => <ReactorScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.stars": (run) => <StarScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.rotation": (run) => <RotationScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.relativity": (run) => (
    <RelativityScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.thermodynamics": (run) => (
    <EngineScene key={run.metadata.run_id} run={run} />
  ),
  "physics.foundations.induction": (run) => <InductionScene key={run.metadata.run_id} run={run} />,
  "physics.foundations.quantum": (run) => <QuantumScene key={run.metadata.run_id} run={run} />,
  "quant.foundations.probability": (run) => <PeopleScene key={run.metadata.run_id} run={run} />,
};
