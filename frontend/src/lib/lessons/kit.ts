/** The lesson of each IB page built from the kit, by model id. */
import type { KitId, KitResponses } from "@/lib/foundations/kit/types";
import { adAs, exchangeRate, externalities, gdp, monetaryPolicy, trade } from "./ibEconomy";
import { distributions, probability, regression } from "./ibMaths";
import {
  background,
  circuits,
  doppler,
  energy,
  fluid,
  gasLaws,
  heating,
  interference,
  resistance,
  slope,
  springs,
  standingWaves,
  waves,
} from "./ibPhysics";
import type { LessonPlan } from "./types";

export const KIT_LESSONS: { readonly [K in KitId]?: LessonPlan<KitResponses[K]> } = {
  "economy.foundations.externalities": externalities,
  "economy.foundations.ad_as": adAs,
  "economy.foundations.monetary_policy": monetaryPolicy,
  "economy.foundations.exchange_rate": exchangeRate,
  "economy.foundations.trade": trade,
  "economy.foundations.gdp": gdp,
  "physics.foundations.slope": slope,
  "physics.foundations.energy": energy,
  "physics.foundations.standing_waves": standingWaves,
  "physics.foundations.doppler": doppler,
  "physics.foundations.heating": heating,
  "physics.foundations.gas_laws": gasLaws,
  "physics.foundations.circuits": circuits,
  "physics.foundations.waves": waves,
  "physics.foundations.interference": interference,
  "physics.foundations.springs": springs,
  "physics.foundations.fluid": fluid,
  "physics.foundations.resistance": resistance,
  "physics.foundations.background": background,
  "quant.foundations.probability": probability,
  "quant.foundations.regression": regression,
  "quant.foundations.distributions": distributions,
};
