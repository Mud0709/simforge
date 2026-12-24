/** The lesson of each IB page built from the kit, by model id. */
import type { KitId, KitResponses } from "@/lib/foundations/kit/types";
import { adAs, exchangeRate, externalities, gdp, trade } from "./ibEconomy";
import { distributions, regression } from "./ibMaths";
import { circuits, doppler, energy, gasLaws, heating, slope, standingWaves } from "./ibPhysics";
import type { LessonPlan } from "./types";

export const KIT_LESSONS: { readonly [K in KitId]?: LessonPlan<KitResponses[K]> } = {
  "economy.foundations.externalities": externalities,
  "economy.foundations.ad_as": adAs,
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
  "quant.foundations.regression": regression,
  "quant.foundations.distributions": distributions,
};
