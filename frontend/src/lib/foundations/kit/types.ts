/**
 * What a page of the later IB Foundations modules is made of. Each module is one definition of
 * this shape: its fields, its question's answer, its numbers and its graphs. `KitLab` turns any
 * of them into a page, so every module gets the same form, reopening, comparison and export.
 */
import type { Data, Layout } from "plotly.js";

import type { components } from "@/lib/api/schema";
import type { NumericFieldSpec } from "@/lib/fields";
import type { Readings } from "@/lib/workspace/readings";
import type { Rule } from "@/lib/workspace/points";

type Schemas = components["schemas"];

/** Each kit module's response, by model id. */
export interface KitResponses {
  "economy.foundations.externalities": Schemas["ExternalitiesResponse"];
  "economy.foundations.ad_as": Schemas["FoundationsAdAsResponse"];
  "economy.foundations.exchange_rate": Schemas["ExchangeRateResponse"];
  "economy.foundations.trade": Schemas["TradeResponse"];
  "economy.foundations.gdp": Schemas["GdpResponse"];
  "physics.foundations.slope": Schemas["SlopeResponse"];
  "physics.foundations.energy": Schemas["EnergyResponse"];
  "physics.foundations.standing_waves": Schemas["StandingWavesResponse"];
  "physics.foundations.doppler": Schemas["DopplerResponse"];
  "physics.foundations.heating": Schemas["HeatingResponse"];
  "physics.foundations.gas_laws": Schemas["GasLawsResponse"];
  "physics.foundations.circuits": Schemas["CircuitsResponse"];
  "quant.foundations.regression": Schemas["FoundationsRegressionResponse"];
  "quant.foundations.distributions": Schemas["DistributionsResponse"];
  "economy.foundations.monetary_policy": Schemas["MonetaryPolicyResponse"];
  "physics.foundations.waves": Schemas["WavesResponse"];
  "physics.foundations.background": Schemas["BackgroundResponse"];
  "physics.foundations.resistance": Schemas["ResistanceResponse"];
  "physics.foundations.fluid": Schemas["FluidResponse"];
  "physics.foundations.springs": Schemas["SpringsResponse"];
  "physics.foundations.interference": Schemas["InterferenceResponse"];
  "economy.foundations.commons": Schemas["CommonsResponse"];
  "economy.foundations.phillips": Schemas["PhillipsResponse"];
  "quant.foundations.expected_value": Schemas["ExpectedValueResponse"];
  "quant.foundations.sampling": Schemas["SamplingResponse"];
  "physics.foundations.charges": Schemas["ChargesResponse"];
  "physics.foundations.deflection": Schemas["DeflectionResponse"];
  "economy.foundations.fiscal_policy": Schemas["FiscalPolicyResponse"];
  "economy.foundations.market_power": Schemas["MarketPowerResponse"];
  "quant.foundations.inverse_normal": Schemas["InverseNormalResponse"];
  "physics.foundations.refraction": Schemas["RefractionResponse"];
  "physics.foundations.greenhouse": Schemas["GreenhouseResponse"];
  "physics.foundations.levels": Schemas["LevelsResponse"];
  "physics.foundations.gold_foil": Schemas["GoldFoilResponse"];
  "physics.foundations.fission": Schemas["FissionResponse"];
  "physics.foundations.stars": Schemas["StarsResponse"];
  "physics.foundations.rotation": Schemas["RotationResponse"];
  "physics.foundations.relativity": Schemas["RelativityResponse"];
  "physics.foundations.thermodynamics": Schemas["ThermodynamicsResponse"];
  "physics.foundations.induction": Schemas["InductionResponse"];
  "physics.foundations.quantum": Schemas["QuantumResponse"];
  "quant.foundations.probability": Schemas["ProbabilityResponse"];
}
export type KitId = keyof KitResponses;
export type KitResponse = KitResponses[KitId];

/** A choice between named options; its default comes from the API contract. */
export interface ChoiceSpec {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  default: string;
  /** One plain line for someone who has never met this choice. */
  plain?: string;
}
/** A list of numbers, typed or pasted into one box. */
export interface ListSpec {
  name: string;
  label: string;
  default: readonly number[];
  min: number;
  max: number;
  plain?: string;
}
export type KitField = NumericFieldSpec | ChoiceSpec | ListSpec;
export const isChoice = (f: KitField): f is ChoiceSpec => "options" in f;
export const isList = (f: KitField): f is ListSpec => Array.isArray(f.default);

export type FormValues = Record<string, string>;

export interface FieldGroup {
  legend: string;
  fields: readonly (KitField | { field: KitField; when: (v: FormValues) => boolean })[];
  /** Settings most people never touch: folded away. */
  more?: boolean;
}

export interface ChartSpec {
  /** The tab's name, when there are several. */
  tab: string;
  title: string;
  data: Data[];
  layout: Partial<Layout>;
  /** Names written on the lines themselves, by the line's name in the legend. */
  names?: Record<string, string>;
  /** One line under the graph. */
  note?: string;
}

/** A table of the full results: a heading, the column names and labelled rows. */
export interface ResultTable {
  title: string;
  columns: readonly string[];
  rows: readonly (readonly [string, ...(number | string | null)[]])[];
}

export interface KitModule<R> {
  groups: readonly FieldGroup[];
  /** Questions to try; a function when they depend on a choice above. */
  tryThis: readonly string[] | ((v: FormValues) => readonly string[]);
  /** What the graph's place says before the first run. */
  before: string;
  /** What another setting becomes when `changed` is set, when its old value would be refused. */
  adjust?: (v: FormValues, changed: string) => Partial<FormValues>;
  readings: (r: R) => Readings;
  answer: (r: R) => string;
  marks: readonly Rule[];
  charts: (r: R) => ChartSpec[];
  tables: (r: R) => ResultTable[];
}
