/** The IB Foundations modules built from one definition each, by model id. */
import { flatten } from "@/lib/export/flatten";
import type { Table } from "@/lib/export/csv";
import { adAs } from "./adAs";
import { exchangeRate } from "./exchangeRate";
import { externalities } from "./externalities";
import { gdp } from "./gdp";
import { circuits } from "./circuits";
import { distributions } from "./distributions";
import { doppler } from "./doppler";
import { energy } from "./energy";
import { gasLaws } from "./gasLaws";
import { heating } from "./heating";
import { interference } from "./interference";
import { monetaryPolicy } from "./monetaryPolicy";
import { probability } from "./probability";
import { regression } from "./regression";
import { slope } from "./slope";
import { standingWaves } from "./standingWaves";
import { trade } from "./trade";
import { springs } from "./springs";
import { fluid } from "./fluid";
import { resistance } from "./resistance";
import { background } from "./background";
import { commons } from "./commons";
import { phillips } from "./phillips";
import { expectedValue } from "./expectedValue";
import { sampling } from "./sampling";
import { charges } from "./charges";
import { deflection } from "./deflection";
import { waves } from "./waves";
import { fiscalPolicy } from "./fiscalPolicy";
import { marketPower } from "./marketPower";
import { inverseNormal } from "./inverseNormal";
import { refraction } from "./refraction";
import { greenhouse } from "./greenhouse";
import { levels } from "./levels";
import { goldFoil } from "./goldFoil";
import { fission } from "./fission";
import { stars } from "./stars";
import { rotation } from "./rotation";
import { relativity } from "./relativity";
import { thermodynamics } from "./thermodynamics";
import { induction } from "./induction";
import { quantum } from "./quantum";
import { meaning } from "./meaning";
import type { KitId, KitModule, KitResponse, KitResponses } from "./types";

export const KIT: { readonly [K in KitId]: KitModule<KitResponses[K]> } = {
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
  "economy.foundations.monetary_policy": monetaryPolicy,
  "physics.foundations.waves": waves,
  "physics.foundations.background": background,
  "physics.foundations.resistance": resistance,
  "physics.foundations.fluid": fluid,
  "physics.foundations.springs": springs,
  "physics.foundations.interference": interference,
  "economy.foundations.commons": commons,
  "economy.foundations.phillips": phillips,
  "quant.foundations.expected_value": expectedValue,
  "quant.foundations.sampling": sampling,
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
  "physics.foundations.rotation": rotation,
  "physics.foundations.relativity": relativity,
  "physics.foundations.thermodynamics": thermodynamics,
  "physics.foundations.induction": induction,
  "physics.foundations.quantum": quantum,
  "quant.foundations.probability": probability,
};

/** The definition that belongs to this response. */
export const kitModule = (r: KitResponse) => KIT[r.model.id as KitId] as KitModule<KitResponse>;

/** A run of any kit module as two tables: every number by name, and every line on its graph. */
export function kitTables(r: KitResponse): Table[] {
  const cells = Object.entries(flatten({ ...r.result })).flatMap(
    ([name, v]): [string, unknown][] =>
      Array.isArray(v)
        ? v.flatMap((item, i) =>
            item !== null && typeof item === "object"
              ? Object.entries(item).map(
                  ([k, x]) => [`${name}.${i + 1}.${k}`, x] as [string, unknown],
                )
              : [[`${name}.${i + 1}`, item]],
          )
        : [[name, v]],
  );
  // Each line is on a graph whose axes name its units, such as "Speed (10⁶ m/s)".
  const axes = new Map(
    kitModule(r)
      .charts(r)
      .flatMap((c) =>
        c.data.map((t) => [
          t.name,
          [c.layout.xaxis, c.layout.yaxis].map((a) => a?.title?.text ?? ""),
        ]),
      ) as [string, [string, string]][],
  );
  const points = r.lines.flatMap((l) => l.x.map((x, i) => [l.label, x, l.y[i]!] as const));
  return [
    {
      name: "results",
      label: "every result",
      columns: [
        { name: "quantity", values: cells.map(([k]) => k) },
        { name: "value", values: cells.map(([, v]) => v as number | string | boolean | null) },
        { name: "what it is", values: cells.map(([k]) => meaning(r.model.id, k)) },
      ],
    },
    {
      name: "graph",
      label: "the graph's lines",
      columns: [
        { name: "line", values: points.map(([l]) => l) },
        { name: "x", values: points.map(([, x]) => x) },
        { name: "y", values: points.map(([, , y]) => y) },
        { name: "x is", values: points.map(([l]) => axes.get(l)?.[0] ?? "") },
        { name: "y is", values: points.map(([l]) => axes.get(l)?.[1] ?? "") },
      ],
    },
  ];
}
