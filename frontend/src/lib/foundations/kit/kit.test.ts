import { describe, expect, it } from "vitest";

import { exportTables } from "@/lib/export/tables";
import { compareRuns } from "@/lib/reference/compare";
import { marksFor } from "@/lib/workspace/points";
import { KIT, kitModule } from ".";
import fixtures from "./fixtures.json";
import { KIT_IDS } from "./ids";
import { named } from "./names";
import { type ChartSpec, type KitResponse, isChoice } from "./types";

// Real responses, written by backend/scripts/export_kit_fixtures.py. The numbers expected of the
// answers below are worked by hand from the page's starting settings, not read from the file.
const RUNS = fixtures as unknown as Record<string, KitResponse>;
const run = (name: string) => {
  const r = RUNS[name];
  if (!r) throw new Error(`no fixture ${name}`);
  return r;
};
const say = (name: string) => kitModule(run(name)).answer(run(name));

describe("every kit module", () => {
  it("has a run in the fixtures", () => {
    const seen = new Set(Object.values(RUNS).map((r) => r.model.id));
    expect([...seen].sort()).toEqual([...KIT_IDS].sort());
  });

  it.each(Object.keys(RUNS))("%s: says something short, plain and complete", (name) => {
    const r = run(name);
    const m = kitModule(r);
    const answer = m.answer(r);
    expect(answer).not.toMatch(/NaN|undefined|null|Infinity|—|^(Yes|No)\b[,.]/);
    expect(answer.split(/\s+/).length).toBeLessThanOrEqual(65);
    expect(answer.match(/[.?](\s|$)/g)!.length).toBeLessThanOrEqual(4);

    const { items, how } = m.readings(r);
    expect(items).toHaveLength(4);
    expect(how).toBeTruthy();
    expect(JSON.stringify([items, m.tables(r)])).not.toMatch(/NaN|undefined|Infinity/);

    for (const c of m.charts(r)) {
      expect(c.data.length).toBeGreaterThan(0);
      expect(c.layout.yaxis?.title).toBeTruthy();
    }
    const tables = exportTables(r);
    expect(tables.map((t) => t.name)).toEqual(["results", "graph"]);
    for (const t of tables)
      expect(new Set(t.columns.map((c) => c.values.length)).size, t.name).toBe(1);
  });

  it.each(KIT_IDS)("%s: asks for exactly the inputs its run stores", (id) => {
    const r = Object.values(RUNS).find((x) => x.model.id === id)!;
    const fields = KIT[id].groups.flatMap((g) => g.fields.map((p) => ("field" in p ? p.field : p)));
    expect(fields.map((f) => f.name).sort()).toEqual(Object.keys(r.parameters).sort());
    // The starting settings of the form are the contract's defaults, as the first run stored them.
    const first = Object.values(RUNS).find((x) => x.model.id === id)!.parameters as Record<
      string,
      unknown
    >;
    for (const f of fields)
      expect(isChoice(f) ? f.default : Number(f.default), f.name).toEqual(first[f.name]);
  });

  it("compares two runs of one module setting by setting", () => {
    const text = JSON.stringify(compareRuns(run("trade: default"), run("trade: tariff")));
    expect(text).toContain("policy");
    expect(text).toContain("tariff");
  });
});

describe("the names on the lines", () => {
  const labels = (name: string, tab = 0) =>
    named(kitModule(run(name)).charts(run(name))[tab]!).annotations!.map((a) => a.text);
  it("names every curve of the economics diagrams", () => {
    expect(labels("externalities: default")).toEqual([
      "<b>MPB = MSB</b>",
      "<b>MPC</b>",
      "<b>MSC</b>",
    ]);
    expect(labels("ad-as: default")).toEqual(["<b>AD₁</b>", "<b>AD₂</b>", "<b>AS</b>"]);
    expect(labels("ad-as: long run")).toEqual([
      "<b>AD₁</b>",
      "<b>AD₂</b>",
      "<b>SRAS</b>",
      "<b>LRAS</b>",
    ]);
    expect(labels("exchange-rate: default").sort()).toEqual(["<b>D₁</b>", "<b>D₂</b>", "<b>S</b>"]);
    expect(labels("trade: tariff")).toEqual([
      "<b>D</b>",
      "<b>S</b>",
      "<b>Pw</b>",
      "<b>Pw + tariff</b>",
    ]);
  });
  it("puts each name on its own line, and apart from the others", () => {
    const line = (name: string, y: number[]) => ({ name, mode: "lines", x: [0, 10], y });
    const { annotations } = named({
      tab: "",
      title: "",
      data: [line("up", [0, 10]), line("down", [10, 0])],
      layout: {},
      names: { up: "U", down: "D" },
    } as ChartSpec);
    const [u, d] = annotations!.map((a) => [Number(a.x), Number(a.y)]);
    expect(u![1]).toBeCloseTo(u![0]!, 9);
    expect(d![1]).toBeCloseTo(10 - d![0]!, 9);
    // They cross at (5, 5), the one place where neither line could be told from the other.
    for (const p of [u!, d!]) expect(Math.abs(p[0]! - 5)).toBeGreaterThan(1.5);
  });
  it("uses only names of lines the module draws", () => {
    for (const r of Object.values(RUNS))
      for (const c of kitModule(r).charts(r))
        if (c.names) expect(named(c).annotations!.length, c.title).toBeGreaterThan(0);
  });
});

/** The places the letters of an answer point at. */
const marked = (name: string) => {
  const r = run(name);
  const m = kitModule(r);
  return m
    .charts(r)
    .flatMap((c) => marksFor(r.model.id, m.answer(r), c.title, c.data))
    .map((p) => [p.x, p.y]);
};

describe("externalities", () => {
  // Qd = 1000 − 50P and Qs = −200 + 100P meet at P = 8, Q = 600. $3 of harm: Q = 500, loss 150.
  it("names the best quantity, the market's and what is lost", () => {
    expect(say("externalities: default")).toMatch(
      /^500 units is best.*makes 600.*\$3 of harm.*\$150/,
    );
    expect(say("externalities: right tax")).toMatch(/\$3 tax moves the market there from 600/);
    expect(say("externalities: small tax")).toMatch(/still too many.*falls from \$150 to \$66\.67/);
    expect(say("externalities: huge tax")).toMatch(/to 300, which is too few.*grows.*\$600/);
    expect(say("externalities: twice the tax")).toMatch(/welfare lost stays at \$150/);
    expect(say("externalities: wrong subsidy")).toMatch(/to 700, which is the wrong way/);
    expect(say("externalities: right permits")).toMatch(/Each permit is worth \$3/);
    expect(say("externalities: loose permits")).toMatch(/The limit changes nothing/);
    expect(say("externalities: help")).toMatch(/^700 units is best.*only makes 600.*\$150/);
  });
  it("points at them", () => {
    // Value of the 500th unit: (1000 − 500)/50 = 10; at 600, 8.
    expect(marked("externalities: default")).toEqual([
      [500, 10],
      [600, 8],
    ]);
  });
});

describe("the AD-AS diagram", () => {
  it("says what moved, in each part of the Keynesian curve and in the long run", () => {
    expect(say("ad-as: default")).toMatch(/^More spending means more output.*\$830.*\$880.*at 80/);
    expect(say("ad-as: bottleneck")).toMatch(/^More spending changes both/);
    expect(say("ad-as: less")).toMatch(/^Less spending means less output.*\$830.*\$780/);
    expect(say("ad-as: long run")).toMatch(/\$820.*\$853.*82 to 85\.3.*ends at 56 instead of 46/);
    expect(say("ad-as: costs")).toMatch(/^Spending didn't change here.*Higher costs/);
    expect(say("ad-as: nothing")).toMatch(/^Spending didn't change, so output stays/);
    expect(say("ad-as: to full")).toMatch(/from 80 to 126.*now at full employment/);
    expect(say("ad-as: from full")).toMatch(/idle workers and machines again/);
    expect(say("ad-as: full")).toMatch(/only means higher prices here.*from 110 to 120/);
    expect(say("ad-as: costs at full")).toMatch(/change in costs does nothing/);
    expect(say("ad-as: both")).toMatch(/both curves moved/);
  });
  it("points at the two crossings and the long run", () => {
    expect(marked("ad-as: full")).toEqual([
      [1000, 110],
      [1000, 120],
    ]);
    expect(marked("ad-as: default")).toEqual([
      [830, 80],
      [880, 80],
    ]);
    // 10x = −270 − 5x and 10x = −220 − 5x, with x the price level above 100.
    const p = marked("ad-as: long run").flat();
    [820, 82, 1000 - 2200 / 15, 100 - 220 / 15, 1000, 56].forEach((v, i) =>
      expect(p[i]).toBeCloseTo(v, 9),
    );
  });
});

describe("exchange rates", () => {
  it("says which way the pound went and why", () => {
    expect(say("exchange-rate: default")).toMatch(/^More demand makes.*\$1\.25 to \$1\.35, up 8%/);
    expect(say("exchange-rate: imports")).toMatch(/^More supply makes the pound weaker/);
    expect(say("exchange-rate: nothing")).toMatch(/^Nothing made the currency/);
  });
  it("says what the central bank does when the rate is fixed", () => {
    // 128 million pounds at $1.25 is $160 million.
    expect(say("exchange-rate: fixed")).toMatch(/£128 million.*sells.*grow by \$160 million/);
    expect(say("exchange-rate: fixed weak")).toMatch(/buys it with \$160 million.*run out/);
  });
});

describe("trade and protection", () => {
  it("counts who gains and who loses", () => {
    expect(say("trade: default")).toMatch(/^Buyers win.*\$5 instead of \$8.*\$2025.*\$1350.*\$675/);
    expect(say("trade: exporter")).toMatch(/^Home firms win.*\$10 instead of \$8.*\$1400.*\$1100/);
    expect(say("trade: tariff")).toMatch(/\$350.*\$725.*\$300.*\$75 worse off/);
    expect(say("trade: quota")).toMatch(/\$800.*\$1400.*Foreign sellers get \$300.*\$600 worse/);
    expect(say("trade: subsidy")).toMatch(/neither win nor lose.*\$400.*\$50 worse off/);
    expect(say("trade: exporter subsidy")).toMatch(/lose the \$900.*\$50 worse off/);
    expect(say("trade: no imports")).toMatch(/A quota of 0 lets nothing in.*\$675 worse off/);
    expect(say("trade: high tariff")).toMatch(/nothing is imported/);
  });
});

describe("measuring GDP", () => {
  it("answers for the average person", () => {
    // 1060/1.04 = 1019.2, up 1.92 %; per person 1.0192/1.03, down 1.05 %.
    expect(say("gdp: default")).toMatch(/^People are worse off.*fell 1%.*rose 6%.*rose 1\.9%/);
    expect(say("gdp: better off")).toMatch(/^People are better off.*none of that came from prices/);
    expect(say("gdp: nothing")).toMatch(/Neither GDP nor prices changed/);
    expect(say("gdp: small prices")).toMatch(/GDP rose 300%.*taken out it rose 298%/);
    expect(say("gdp: same people")).not.toContain("population");
    expect(marked("gdp: default").map(([x]) => x)).toHaveLength(3);
  });
});
