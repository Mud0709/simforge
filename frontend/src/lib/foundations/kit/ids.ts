/** The kit's modules by id, with the page of each. Plain data, so anything can import it. */
import type { KitId, KitResponse } from "./types";

export const KIT_PAGES: Readonly<Record<KitId, string>> = {
  "economy.foundations.externalities": "/foundations/economy/externalities",
  "economy.foundations.ad_as": "/foundations/economy/ad-as",
  "economy.foundations.exchange_rate": "/foundations/economy/exchange-rate",
  "economy.foundations.trade": "/foundations/economy/trade",
  "economy.foundations.gdp": "/foundations/economy/gdp",
  "physics.foundations.slope": "/foundations/physics/slope",
  "physics.foundations.energy": "/foundations/physics/energy",
  "physics.foundations.standing_waves": "/foundations/physics/standing-waves",
  "physics.foundations.doppler": "/foundations/physics/doppler",
  "physics.foundations.heating": "/foundations/physics/heating",
  "physics.foundations.gas_laws": "/foundations/physics/gas-laws",
  "physics.foundations.circuits": "/foundations/physics/circuits",
  "quant.foundations.regression": "/foundations/quant/correlation",
  "quant.foundations.distributions": "/foundations/quant/distributions",
  "economy.foundations.monetary_policy": "/foundations/economy/monetary-policy",
  "physics.foundations.waves": "/foundations/physics/waves",
  "physics.foundations.background": "/foundations/physics/background",
  "physics.foundations.resistance": "/foundations/physics/resistance",
  "physics.foundations.fluid": "/foundations/physics/fluid",
  "physics.foundations.springs": "/foundations/physics/springs",
  "physics.foundations.interference": "/foundations/physics/interference",
  "economy.foundations.commons": "/foundations/economy/commons",
  "economy.foundations.phillips": "/foundations/economy/phillips",
  "quant.foundations.expected_value": "/foundations/quant/expected-value",
  "quant.foundations.sampling": "/foundations/quant/sampling",
  "physics.foundations.charges": "/foundations/physics/charges",
  "physics.foundations.deflection": "/foundations/physics/deflection",
  "economy.foundations.fiscal_policy": "/foundations/economy/fiscal-policy",
  "economy.foundations.market_power": "/foundations/economy/market-power",
  "quant.foundations.inverse_normal": "/foundations/quant/inverse-normal",
  "physics.foundations.refraction": "/foundations/physics/refraction",
  "physics.foundations.greenhouse": "/foundations/physics/greenhouse",
  "physics.foundations.levels": "/foundations/physics/energy-levels",
  "physics.foundations.gold_foil": "/foundations/physics/gold-foil",
  "physics.foundations.fission": "/foundations/physics/fission",
  "physics.foundations.stars": "/foundations/physics/stars",
  "quant.foundations.probability": "/foundations/quant/probability",
};

export const KIT_IDS = Object.keys(KIT_PAGES) as KitId[];

export const isKit = (r: { model: { id: string } }): r is KitResponse => r.model.id in KIT_PAGES;
