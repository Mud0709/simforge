/** IB Foundations E9: measuring economic activity and inflation (Econ 3.1 and 3.3). */
import { spec } from "@/lib/fields";
import { percent } from "@/lib/workspace/answers/words";
import { COLOURS, money } from "./build";
import type { KitModule, KitResponses } from "./types";

type R = KitResponses["economy.foundations.gdp"];
const S = "GdpRequest";
const plain = { slider: null };

/** "rose 6%", "fell 1%", "didn't change". */
const moved = (g: number, sig = 2) =>
  Math.abs(g) < 5e-5 ? "didn't change" : `${g > 0 ? "rose" : "fell"} ${percent(Math.abs(g), sig)}`;

function answer({ result: { growth: g } }: R): string {
  const each = g.real_gdp_per_person;
  const start =
    Math.abs(each) < 5e-5
      ? "The country made as much per person as before: real GDP per person didn't change."
      : `The country made ${each > 0 ? "more" : "less"} per person: real GDP per person ${moved(each)}.`;
  const flat = (x: number) => Math.abs(x) < 5e-5;
  // Income from abroad can turn it round: what people keep is GNI, not GDP.
  const kept = g.real_gni_per_person;
  const but =
    !flat(kept) && !flat(each) && kept > 0 !== each > 0
      ? ` But with income from abroad counted, income per person (real GNI) ${moved(kept)}.`
      : "";
  // Enough figures for the two rates to look different when prices did change.
  const sig = [2, 3, 4].find((n) => moved(g.nominal_gdp, n) !== moved(g.real_gdp, n)) ?? 5;
  const prices = !flat(g.deflator)
    ? `In dollars GDP ${moved(g.nominal_gdp, sig)}, but with price changes taken out it ${moved(g.real_gdp, sig)}.`
    : flat(g.real_gdp)
      ? "Neither GDP nor prices changed."
      : `GDP ${moved(g.real_gdp)}, and none of that came from prices.`;
  return flat(g.population)
    ? `${start}${but} ${prices}`
    : `${start}${but} ${prices} The population ${moved(g.population)}, so that income is shared between ${g.population > 0 ? "more" : "fewer"} people.`;
}

export const gdp: KitModule<R> = {
  groups: [
    {
      legend: "Year 1",
      fields: [
        spec(S, "nominal_gdp_1", "GDP in year 1", "$ billion", {
          ...plain,
          plain: "The value of everything the country made that year.",
        }),
        spec(S, "deflator_1", "GDP deflator in year 1", "index", {
          ...plain,
          plain: "The level of prices. 100 is the starting point.",
        }),
        spec(S, "population_1", "Population in year 1", "million", {
          ...plain,
          plain: "How many people share it.",
        }),
        spec(S, "income_abroad_1", "Net income from abroad in year 1", "$ billion", {
          ...plain,
          plain: "What its people earn abroad, minus what foreigners earn here.",
        }),
      ],
    },
    {
      legend: "Year 2",
      fields: [
        spec(S, "nominal_gdp_2", "GDP in year 2", "$ billion", {
          ...plain,
          plain: "The same a year later, in that year’s prices.",
        }),
        spec(S, "deflator_2", "GDP deflator in year 2", "index", {
          ...plain,
          plain: "104 means prices are 4% higher than at 100.",
        }),
        spec(S, "population_2", "Population in year 2", "million", {
          ...plain,
          plain: "How many people share it now.",
        }),
        spec(S, "income_abroad_2", "Net income from abroad in year 2", "$ billion", {
          ...plain,
          plain: "The same a year later.",
        }),
      ],
    },
    {
      legend: "What households buy, for the price index (HL)",
      more: true,
      fields: [
        spec(S, "food_weight", "Food: share of spending", "%", plain),
        spec(S, "food_rise", "Food: price rise", "%", plain),
        spec(S, "housing_weight", "Housing: share of spending", "%", plain),
        spec(S, "housing_rise", "Housing: price rise", "%", plain),
        spec(S, "transport_weight", "Transport: share of spending", "%", plain),
        spec(S, "transport_rise", "Transport: price rise", "%", plain),
        spec(S, "other_weight", "Everything else: share of spending", "%", plain),
        spec(S, "other_rise", "Everything else: price rise", "%", plain),
      ],
    },
  ],
  tryThis: [
    "Set the deflator in year 2 to 100. How much of the growth was only rising prices?",
    "How fast must GDP grow for real GDP per person to stay the same?",
    "Double the rise in housing prices, then the rise in food prices. Which one adds more to inflation?",
  ],
  before: "Enter two years and run. Growth before and after taking out prices appears here.",
  readings: ({ result: r }) => ({
    items: [
      { label: "Real GDP per person, year 2", value: money(r.year_2.real_gdp_per_person) },
      { label: "Real GDP per person, year 1", value: money(r.year_1.real_gdp_per_person) },
      { label: "Real GDP growth", value: percent(r.growth.real_gdp, 3) },
      { label: "Inflation from the price index", value: percent(r.inflation, 3) },
    ],
    how: "From the definitions, in base-year prices",
  }),
  answer,
  marks: [
    {
      chart: "Growth",
      phrase: /GDP per person (?:rose|fell) [\d.,]+%/,
      trace: "Growth",
      at: () => 2,
    },
    {
      chart: "Growth",
      phrase: /(?:In dollars|\.) GDP (?:rose|fell) [\d.,]+%/,
      trace: "Growth",
      at: () => 0,
    },
    {
      chart: "Growth",
      phrase: /taken out it (?:rose|fell) [\d.,]+%/,
      trace: "Growth",
      at: () => 1,
    },
  ],
  charts: ({ result: r }) => [
    {
      tab: "Growth",
      title: "Growth from year 1 to year 2",
      data: [
        {
          type: "bar",
          name: "Growth",
          x: ["In dollars (nominal)", "Without price changes (real)", "Real, per person"],
          y: [r.growth.nominal_gdp, r.growth.real_gdp, r.growth.real_gdp_per_person].map(
            (g) => 100 * g,
          ),
          marker: { color: [COLOURS.grey, COLOURS.blue, COLOURS.green] },
        },
      ],
      layout: { showlegend: false, yaxis: { title: { text: "Growth of GDP (%)" } } },
    },
    {
      tab: "Inflation",
      title: "What each category adds to inflation",
      data: [
        {
          type: "bar",
          name: "Adds to inflation",
          x: r.categories.map((c) => c.name.charAt(0).toUpperCase() + c.name.slice(1)),
          y: r.categories.map((c) => 100 * c.contribution),
          marker: { color: COLOURS.orange },
        },
      ],
      layout: {
        showlegend: false,
        yaxis: { title: { text: "Added to inflation (percentage points)" } },
      },
      note: `Together they give an inflation rate of ${percent(r.inflation, 3)}.`,
    },
  ],
  tables: ({ result: { year_1: a, year_2: b, growth: g, ...r } }) => [
    {
      title: "Two years",
      columns: ["Year 1", "Year 2"],
      rows: [
        ["Nominal GDP ($ billion)", a.nominal_gdp, b.nominal_gdp],
        ["Real GDP ($ billion, base-year prices)", a.real_gdp, b.real_gdp],
        ["Real GDP per person ($)", a.real_gdp_per_person, b.real_gdp_per_person],
        ["Nominal GNI ($ billion)", a.nominal_gni, b.nominal_gni],
        ["Real GNI ($ billion, base-year prices)", a.real_gni, b.real_gni],
        ["Real GNI per person ($)", a.real_gni_per_person, b.real_gni_per_person],
      ],
    },
    {
      title: "Growth from year 1 to year 2",
      columns: ["Change"],
      rows: [
        ["Nominal GDP", percent(g.nominal_gdp, 3)],
        ["GDP deflator", percent(g.deflator, 3)],
        ["Real GDP", percent(g.real_gdp, 3)],
        ["Population", percent(g.population, 3)],
        ["Real GDP per person", percent(g.real_gdp_per_person, 3)],
        ["Real GNI per person", percent(g.real_gni_per_person, 3)],
      ],
    },
    {
      title: "The price index (HL)",
      columns: ["Share of spending", "Price index", "Adds to inflation"],
      rows: [
        ...r.categories.map(
          (c) => [c.name, percent(c.weight, 3), c.price_index, percent(c.contribution, 3)] as const,
        ),
        ["All", "100%", r.price_index, percent(r.inflation, 3)] as const,
      ],
    },
  ],
};
