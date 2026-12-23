/** The kit's modules by id, with the page of each. Plain data, so anything can import it. */
import type { KitId, KitResponse } from "./types";

export const KIT_PAGES: Readonly<Record<KitId, string>> = {
  "economy.foundations.externalities": "/foundations/economy/externalities",
  "economy.foundations.ad_as": "/foundations/economy/ad-as",
  "economy.foundations.exchange_rate": "/foundations/economy/exchange-rate",
  "economy.foundations.trade": "/foundations/economy/trade",
  "economy.foundations.gdp": "/foundations/economy/gdp",
};

export const KIT_IDS = Object.keys(KIT_PAGES) as KitId[];

export const isKit = (r: { model: { id: string } }): r is KitResponse => r.model.id in KIT_PAGES;
