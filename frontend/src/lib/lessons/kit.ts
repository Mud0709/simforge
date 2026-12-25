/** The lesson of each IB page built from the kit, by model id. */
import type { KitId, KitResponses } from "@/lib/foundations/kit/types";
import {
  adAs,
  commons,
  exchangeRate,
  externalities,
  gdp,
  monetaryPolicy,
  phillips,
  trade,
} from "./ibEconomy";
import { distributions, expectedValue, probability, regression, sampling } from "./ibMaths";
import {
  background,
  charges,
  circuits,
  deflection,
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
import { fiscalPolicy } from "./ibEconomy";
import { marketPower } from "./ibEconomy";
import { inverseNormal } from "./ibMaths";
import { refraction } from "./ibPhysics";
import { greenhouse } from "./ibModern";
import { levels } from "./ibModern";
import { goldFoil } from "./ibModern";
import { fission } from "./ibModern";
import { stars } from "./ibModern";
import type { LessonPlan } from "./types";

export const KIT_LESSONS: { readonly [K in KitId]?: LessonPlan<KitResponses[K]> } = {
  "economy.foundations.externalities": externalities,
  "economy.foundations.ad_as": adAs,
  "economy.foundations.monetary_policy": monetaryPolicy,
  "economy.foundations.exchange_rate": exchangeRate,
  "economy.foundations.trade": trade,
  "economy.foundations.gdp": gdp,
  "economy.foundations.commons": commons,
  "economy.foundations.phillips": phillips,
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
  "physics.foundations.charges": charges,
  "physics.foundations.deflection": deflection,
  "economy.foundations.fiscal_policy": fiscalPolicy,
  "economy.foundations.market_power": marketPower,
  "quant.foundations.inverse_normal": inverseNormal,
  "physics.foundations.refraction": refraction,
  "physics.foundations.greenhouse": greenhouse,
  "physics.foundations.levels": levels,
  "physics.foundations.gold_foil": goldFoil,
  "physics.foundations.fission": fission,
  "physics.foundations.stars": stars,
  "quant.foundations.probability": probability,
  "quant.foundations.regression": regression,
  "quant.foundations.distributions": distributions,
  "quant.foundations.expected_value": expectedValue,
  "quant.foundations.sampling": sampling,
};
