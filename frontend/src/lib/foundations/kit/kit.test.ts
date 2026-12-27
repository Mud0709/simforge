import { describe, expect, it } from "vitest";

import { exportTables } from "@/lib/export/tables";
import { compareRuns } from "@/lib/reference/compare";
import { marksFor } from "@/lib/workspace/points";
import { KIT, kitModule } from ".";
import { atPoint } from "./charges";
import fixtures from "./fixtures.json";
import { readList, startsOf } from "./build";
import { KIT_IDS } from "./ids";
import { named } from "./names";
import { type ChartSpec, type KitResponse, type KitResponses, isChoice, isList } from "./types";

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
      expect(isChoice(f) || isList(f) ? f.default : Number(f.default), f.name).toEqual(
        first[f.name],
      );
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
  const curves = (run: string) => labels(run).filter((t) => !/^<b>(PL|Y)/.test(t!));
  const drawn = (run: string, name: string) =>
    kitModule(RUNS[run]!)
      .charts(RUNS[run]!)[0]!
      .data.find((t) => t.name === name) as { x: number[]; y: number[] } | undefined;
  it("draws the policy: supply moved by the tax or subsidy, or a wall at the permits", () => {
    const cost = drawn("externalities: right tax", "Cost to sellers (MPC)")!;
    const taxed = drawn("externalities: right tax", "Cost with the tax")!;
    // A tax of $3 lifts the whole line by 3.
    taxed.y.forEach((y, i) => expect(y - [cost.y[0]!, cost.y.at(-1)!][i]!).toBeCloseTo(3, 9));
    expect(drawn("externalities: small subsidy", "Cost with the subsidy")).toBeDefined();
    const wall = drawn("externalities: permits", "Permits allowed")!;
    expect(wall.x[0]).toBe(wall.x[1]);
    expect(drawn("externalities: default", "Cost with the tax")).toBeUndefined();
  });
  it("moves short-run supply through the long-run point, with the slope it had", () => {
    const [was, now] = [
      drawn("ad-as: long run", "Short-run supply")!,
      drawn("ad-as: long run", "Short-run supply in the long run")!,
    ];
    const steep = (l: { x: number[]; y: number[] }) =>
      (l.y.at(-1)! - l.y[0]!) / (l.x.at(-1)! - l.x[0]!);
    expect(steep(now)).toBeCloseTo(steep(was), 9);
    const end = drawn("ad-as: long run", "In the long run, before and after")!;
    expect(now.y[0]! + steep(now) * (end.x[1]! - now.x[0]!)).toBeCloseTo(end.y[1]!, 9);
  });
  it("names every curve of the economics diagrams", () => {
    expect(labels("externalities: default")).toEqual([
      "<b>P*</b>",
      "<b>Q*</b>",
      "<b>Pm</b>",
      "<b>Qm</b>",
      "<b>MPB = MSB</b>",
      "<b>MPC</b>",
      "<b>MSC</b>",
    ]);
    expect(curves("ad-as: default")).toEqual(["<b>AD₁</b>", "<b>AD₂</b>", "<b>AS</b>"]);
    expect(curves("ad-as: long run")).toEqual([
      "<b>AD₁</b>",
      "<b>AD₂</b>",
      "<b>SRAS₁</b>",
      "<b>LRAS</b>",
      "<b>SRAS₂</b>",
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
    for (const [name, r] of Object.entries(RUNS))
      // A ride that never starts has a graph of one point, with no line to write on.
      for (const c of name === "energy: stuck" ? [] : kitModule(r).charts(r))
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
    expect(say("ad-as: long run")).toMatch(
      /\$820.*\$853.*82 to 85\.3.*wages fall until.*\$1000.*ends at 56.*instead of 46/,
    );
    expect(say("ad-as: long run, above")).toMatch(
      /more than the economy can keep making.*wages rise/,
    );
    expect(say("ad-as: long run, level")).toMatch(/just what the economy can keep making/);
    expect(say("ad-as: costs")).toMatch(/^Spending didn't change here.*Higher costs/);
    expect(say("ad-as: nothing")).toMatch(/^Spending didn't change, so output stays/);
    expect(say("ad-as: to full")).toMatch(
      /from 80 to 126.*now at full employment. People want \$130 billion more/,
    );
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

describe("a pipe closed at one end", () => {
  it("moves an even harmonic to the odd one below when it is chosen, and nothing else", () => {
    const adjust = KIT["physics.foundations.standing_waves"].adjust!;
    const closed = (harmonic: string, changed = "medium") =>
      adjust({ medium: "closed_pipe", harmonic }, changed);
    expect(closed("2")).toEqual({ harmonic: "1" });
    expect(closed("6")).toEqual({ harmonic: "5" });
    expect(closed("3")).toEqual({});
    expect(closed("2", "harmonic")).toEqual({}); // typed by hand: the server says why not
    expect(adjust({ medium: "open_pipe", harmonic: "2" }, "medium")).toEqual({});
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
    expect(say("gdp: default")).toMatch(
      /^The country made less per person.*fell 1%.*rose 6%.*rose 1\.9%/,
    );
    expect(say("gdp: better off")).toMatch(
      /^The country made more per person.*none of that came from prices/,
    );
    expect(say("gdp: nothing")).toMatch(/Neither GDP nor prices changed/);
    expect(say("gdp: small prices")).toMatch(/GDP rose 300%.*taken out it rose 298%/);
    expect(say("gdp: same people")).not.toContain("population");
    expect(marked("gdp: default").map(([x]) => x)).toHaveLength(3);
  });
});

describe("forces on a slope", () => {
  // 5 kg at 30°: 49.05 sin 30° = 24.525 N down the slope, N = 42.479, 0.4N = 16.99, 0.3N = 12.74.
  it("says whether the block slides and what would stop it", () => {
    expect(say("slope: default")).toMatch(/slide down, 2\.36 m\/s.*24\.5 N.*17 N.*12\.7 N.*21\.8°/);
    expect(say("slope: rests")).toMatch(/^The block will not slide.*12\.7 N.*19 N.*21\.8°/);
    expect(say("slope: flat")).toMatch(/nothing pulls it along the slope/);
    expect(say("slope: held")).toMatch(/up the slope with 5\.48 N.*41\.5 N/);
    expect(say("slope: up")).toMatch(
      /slide up the slope, 4\.55 m\/s.*35\.5 N more than the pull of its weight/,
    );
    expect(say("slope: weak push")).toMatch(/Even with the push.*A push of 7\.53 N would hold it/);
    expect(say("slope: tipped")).toMatch(/the push is the cause.*only 10\.5 N.*15 N.*would stay/);
    expect(say("slope: pushed flat")).toMatch(/^The block will slide, .*pushed along with 30 N/);
    expect(say("slope: ice")).toMatch(/With no friction it slides on any slope/);
    expect(say("slope: lifts")).toMatch(/No push at this angle can hold it/);
  });
  it("points at the friction only where the graph shows that number", () => {
    const [p, ...rest] = marked("slope: default");
    expect(rest).toEqual([]);
    expect(p![1]).toBeCloseTo(0.3 * 5 * 9.81 * Math.cos(Math.PI / 6), 9);
  });
});

describe("work, energy and power", () => {
  // 2 kg from 5 m: 98.1 J, and √(2g × 5) = 9.90 m/s without resistance.
  it("follows the energy to where it goes", () => {
    expect(say("energy: default")).toMatch(/of the 98\.1 J.*51\.8 J becomes.*46\.3 J.*9\.9 m\/s/);
    expect(say("energy: smooth")).toMatch(/^All the energy goes into movement.*9\.9 m\/s/);
    expect(say("energy: rolls back")).toMatch(
      /stops before the end, with no movement energy left.*pull it back/,
    );
    expect(say("energy: stops")).toMatch(/stops before the end.*hold it there/);
    expect(say("energy: stuck")).toMatch(/goes nowhere: all 98\.1 J/);
    expect(say("energy: motor")).toMatch(/of the 200 J.*98\.1 J lifts.*102 J is wasted.*49%/);
  });
  it("points at the end of each line", () => {
    const [moving, heat] = marked("energy: default");
    expect([moving![0], heat![0]]).toEqual([12, 12]);
    expect(Number(moving![1]) + Number(heat![1])).toBeCloseTo(98.1, 9);
  });
});

describe("standing waves", () => {
  it("lists the notes: v/2L and its multiples, or the odd multiples of v/4L", () => {
    expect(say("standing-waves: default")).toMatch(
      /220 Hz, 440 Hz, 660 Hz and every other.*3 nodes/,
    );
    expect(say("standing-waves: closed")).toMatch(
      /100 Hz, 300 Hz, 500 Hz.*none of the even.*1 node\./,
    );
    expect(say("standing-waves: open")).toMatch(/220 Hz.*the air stands still at 1 node\./);
  });
});

describe("the Doppler effect", () => {
  it("compares what is received with what was sent", () => {
    // 500 × 340/310 = 548.4, 500 × 340/370 = 459.5, 500 × 370/340 = 544.1.
    expect(say("doppler: default")).toMatch(
      /hear 548 Hz instead of 500 Hz.*passed you hear 459 Hz/,
    );
    expect(say("doppler: away")).toMatch(/hear 459 Hz.*you heard 548 Hz/);
    expect(say("doppler: listener")).toMatch(/hear 544 Hz.*would hear 456 Hz/);
    expect(say("doppler: light")).toMatch(/662\.9 nm instead of 656\.3 nm, a red shift/);
    expect(say("doppler: still")).toMatch(/^Nothing moves/);
  });
  it("points at both notes", () => {
    const [a, b] = marked("doppler: default");
    expect(a![1]).toBeCloseTo((500 * 340) / 310, 9);
    expect(b![1]).toBeCloseTo((500 * 340) / 370, 9);
  });
});

describe("heating", () => {
  it("says where the temperature stops and what the sample is now", () => {
    // 21 kJ warms the ice, 167 kJ melts it, 210 kJ warms the water: boiling from about 398 s.
    expect(say("heating: default")).toMatch(/melts at 0 °C and while it boils at 100 °C.*18%/);
    expect(say("heating: melting")).toMatch(/melting at 0 °C, with 47% of it melted/);
    expect(say("heating: from liquid")).not.toMatch(/melts/);
    expect(say("heating: steam")).toMatch(/doesn't stop rising here/);
  });
  it("points at the flat parts, not at the ends of the curve", () => {
    expect(marked("heating: default").map((p) => p[1])).toEqual([0, 100, 100]);
    expect(marked("heating: from liquid")[0]![1]).toBe(100);
  });
});

describe("the gas laws", () => {
  it("says what changed and why the particles do it", () => {
    expect(say("gas-laws: default")).toMatch(/squeeze.*1 litre.*rises from 100 to 200 kPa/);
    expect(say("gas-laws: expand")).toMatch(/expand to 4 litres.*falls from 100 to 50 kPa/);
    expect(say("gas-laws: pressure")).toMatch(
      /heat the gas from 300 to 450 K.*expands to 3 litres/,
    );
    expect(say("gas-laws: cool")).toMatch(/cool from 300 to 150 K/);
    expect(say("gas-laws: volume")).toMatch(/from 300 to 450 K in a closed box.*100 to 150 kPa/);
    expect(say("gas-laws: nothing")).toMatch(/^Nothing happens/);
  });
  it("points at the gas before and after", () => {
    expect(marked("gas-laws: default")).toEqual([
      [2, 100],
      [1, 200],
    ]);
  });
});

describe("circuits", () => {
  it("shares the current or the voltage as the layout does", () => {
    // 1 + 3 + (6 and 12 in parallel = 4) = 8 Ω across 12 V: 1.5 A.
    expect(say("circuits: default")).toMatch(/1\.5 A.*R₂ gets 1 A and R₃ gets 0\.5 A.*6 V.*4\.5 V/);
    expect(say("circuits: series")).toMatch(/same current, 0\.5 A.*largest one, R₃.*6 V/);
    // 12 V over 1 + 6 + 12 + 12 = 31 Ω: 0.387 A, and 4.65 V across each 12 Ω.
    expect(say("circuits: two equal")).toMatch(/R₂ and R₃ are the largest and get 4\.65 V each/);
    expect(say("circuits: parallel")).toMatch(/same voltage, 12 V.*smallest one, R₁.*4 A\.$/);
  });
  it("points at the bars", () => {
    expect(marked("circuits: default").map((p) => p[1])).toEqual([1.5, 1, 0.5, 4.5]);
  });
});

describe("where a moved curve starts its slide", () => {
  const line = (id: string, y: number[]) => ({ id, label: `the ${id}`, x: [0, 1], y });
  it("starts at the curve before the change, or at the world price", () => {
    const lines = [
      line("ad", [5, 4]),
      line("ad_after", [7, 6]),
      line("as", [1, 2]),
      line("world", [3, 3]),
      line("price", [4, 4]),
    ];
    expect(startsOf(lines)).toEqual({
      "the ad_after": { x: [0, 1], y: [5, 4] },
      "the price": { x: [0, 1], y: [3, 3] },
    });
  });
});

describe("correlation", () => {
  // Worked by hand: mean x 4.5, mean y 61, Sxx 42, Sxy 151, Syy 830. So a = 151/42 = 3.60,
  // b = 61 − 4.5a = 44.8, r = 151/√(42 × 830) = 0.809 and y(5.5) = 61 + a = 64.6.
  it("says how well the line predicts, and what it gives", () => {
    expect(say("correlation: default")).toMatch(
      /^x predicts y roughly.*r = 0\.809.*3\.6 more in y.*At x = 5\.5 .*y = 64\.6/,
    );
    expect(marked("correlation: default")).toEqual([[5.5, expect.closeTo(61 + 151 / 42, 9)]]);
    // y(20) = 61 + 15.5a = 117.
    expect(say("correlation: outside")).toMatch(/y = 117, but the data only cover x from 1 to 8/);
    // x on y: 4.5 + (60 − 61) × 151/830 = 4.32.
    expect(say("correlation: x from y")).toMatch(
      /^y predicts x roughly.*0\.182 more in x.*x = 4\.32/,
    );
    // r = 0.99990: three figures would read as 1.
    expect(say("correlation: nearly one")).toMatch(/lie close to .*r = 0\.9999\)/);
    expect(say("correlation: tiny")).toMatch(/\d × 10⁻¹⁰ more in y/);
    expect(say("correlation: odd point")).not.toMatch(/just guessing/);
    expect(say("correlation: flat")).toMatch(/every y is 5/);
    expect(say("correlation: none")).toMatch(/hardly helps.*r = 0\).*the mean, 1\.5/);
    // The points (1, 7), (2, 5), (4, 1) are on y = 9 − 2x.
    expect(say("correlation: exact")).toMatch(
      /one straight line \(r = −1\).*2 less.*y = 3\. With only 3 pairs/,
    );
  });
});

describe("binomial and normal distributions", () => {
  it("sets the tries beside the exact chance", () => {
    // (210 + 252 + 210)/1024 = 65.6%; 1.96√(0.656 × 0.344/1000) is about 3 points.
    expect(say("distributions: default")).toMatch(
      /^After 1,000 tries, 66% landed on 4 to 6 successes, .*65\.6%.*within 3 percentage points/,
    );
    expect(say("distributions: normal")).toMatch(/between 162 and 178, .*chance is 68\.3%/);
    // 10/1024 is 0.977%, so ten hits take 1024 tries.
    expect(say("distributions: one count")).toMatch(/on exactly 1 success, .*0\.977%.*2,000 tries/);
    expect(say("distributions: certain")).toMatch(
      /100% landed .*is certain \(100%\).*nothing to even/,
    );
    // 1/1024 against 10 tries, one of which hit.
    expect(say("distributions: rare")).toMatch(/^After 10 tries, 10% .*0\.0977%.*too few.*20,000/);
    // Three standard deviations: about 2.7 of 1000 miss.
    expect(say("distributions: usual")).toMatch(/99\.7%.*too few.*4,000 tries/);
    expect(say("distributions: tail")).toMatch(
      /0% landed.*practically impossible \(less than 0\.0001%\)/,
    );
    expect(marked("distributions: default")).toEqual([[1000, 0.66]]);
  });
  it("shades the whole of a range that lies on the graph", () => {
    const r = run("distributions: normal");
    const area = kitModule(r)
      .charts(r)[0]!
      .data.find((t) => t.name === "Your range") as {
      x: number[];
    };
    expect([Math.min(...area.x), Math.max(...area.x)]).toEqual([162, 178]);
  });
});

describe("springs, fluids, resistance and decay chains", () => {
  it("springs", () => {
    // x = 0.5 x 9.81/50 = 9.81 cm; mgx = 4.905 x 0.0981 = 0.481 J, and the spring keeps half.
    expect(say("springs: default")).toMatch(/0\.241 J.*4\.91 N.*9\.81 cm.*0\.481 J.*other half/);
    // ½ x 50 x 0.1² = 0.25 J, and √(2 x 0.25/0.5) = 1 m/s.
    expect(say("springs: launch")).toMatch(/0\.25 J.*10 cm.*1 m\/s/);
    expect(say("springs: slack")).toMatch(/not squeezed.*stays/);
  });
  it("a ball in a fluid", () => {
    // 2 x 0.001² x 9.81 x 6540/(9 x 1.4) = 1.018 cm/s; ln 100 x 1.238 ms = 5.7 ms.
    expect(say("fluid: default")).toMatch(/^It falls at 1\.02 cm\/s.*99%.*5\.7 ms/);
    expect(say("fluid: rises")).toMatch(/^It doesn't fall.*rises.*A real ball.*take/);
    expect(say("fluid: default")).not.toMatch(/real ball/);
    expect(say("fluid: floats")).toMatch(/doesn't fall at all.*balances/);
    expect(say("fluid: too fast")).toMatch(/too fast for Stokes' law.*slower/);
    // 99% is the height of the marked point as well.
    const [[, y]] = marked("fluid: default") as [number[]];
    expect(y! / 1.0184).toBeCloseTo(0.99, 2);
    const adjust = KIT["physics.foundations.fluid"].adjust!;
    expect(adjust({ viscosity: "0.001", fluid_density: "1260" }, "viscosity")).toEqual({
      fluid_density: "1000",
    });
    expect(adjust({ viscosity: "0.001", fluid_density: "1111" }, "viscosity")).toEqual({});
    expect(adjust({ viscosity: "0.002", fluid_density: "1260" }, "viscosity")).toEqual({});
  });
  it("resistance", () => {
    // 1.1e-6/(π x 0.0002²) = 8.754 ohms, and 6/8.754 = 0.685 A.
    expect(say("resistance: default")).toMatch(/8\.75 Ω.*6 V.*0\.685 A.*twice.*quarter/);
    // At 25 °C the thermistor is 1000 ohms, like the resistor: they share the 6 V equally.
    expect(say("resistance: room")).toMatch(/25 °C.*reads 3 V/);
    expect(say("resistance: thermistor")).toMatch(/Warmer means less.*goes (up|down)/);
    expect(say("resistance: light")).toMatch(/lux.*Brighter means less.*goes (up|down)/);
  });
  it("background count and a decay chain", () => {
    // 400/4 + 40 = 140. 440/2 = 220 = 180 + 40, at 5 x log2(400/180) = 5.76 min.
    expect(say("background: default")).toMatch(
      /40 counts.*140 a minute.*100 come.*5\.76 min.*5 min/,
    );
    expect(say("background: none")).toMatch(/nothing else is.*true half-life/);
    expect(say("background: tiny")).toMatch(/^Hardly anything else is.*0\.001 counts/);
    expect(say("background: drowned")).toMatch(/never even halves/);
    // Half-lives of 5 and 10: the peak is at 10 min, with half of the 1000 as daughters.
    expect(say("background: chain")).toMatch(
      /largest after 10 min, at 500.*on average 250 parents.*250 stable/,
    );
    const [[time, most]] = marked("background: chain") as [[number, number]];
    expect(time).toBeCloseTo(10, 9);
    expect(most).toBeCloseTo(500, 9);
  });
  it("a Sankey diagram's arrows are as wide as their shares", () => {
    const r = run("energy: motor");
    const chart = kitModule(r)
      .charts(r)
      .find((c) => c.tab === "Sankey")!;
    const [useful, lost] = chart.data as { x: number[]; y: number[] }[];
    const share =
      100 * (r as unknown as { result: { motor: { efficiency: number } } }).result.motor.efficiency;
    expect(useful!.y[0]! - useful!.y.at(-1)!).toBeCloseTo(share, 9);
    expect(lost!.y[0]! - lost!.y.at(-1)!).toBeCloseTo(100 - share, 9);
  });
});

describe("waves, monetary policy and conditional probability", () => {
  it("travelling waves", () => {
    // λ = 1/2 = 0.5 m, so 0.75 m is one and a half of them; 0.6 m is 1.2, and 0.2 x 360 = 72.
    expect(say("waves: default")).toMatch(/0\.5 m, .*1\.5 wavelengths away.*opposite/);
    expect(say("waves: in step")).toMatch(/2 wavelengths away.*together/);
    expect(say("waves: between")).toMatch(/1\.2 wavelengths away.*72°/);
    expect(say("waves: source")).toMatch(/the source itself/);
    expect(marked("waves: default")[0]![0]).toBeCloseTo(0.75, 9);
  });
  it("two-source interference", () => {
    // s = 633 nm x 2 m / 0.25 mm = 5.064 mm, so the first dark place is at half of it, 2.532.
    const light = say("interference: default");
    expect(light).toMatch(/first 2\.53 mm.*5 mm out.*0\.987 wavelengths.*almost in step.*bright/);
    expect(say("interference: dark")).toMatch(/0\.5 wavelengths, so they arrive opposite.*dark/);
    expect(say("interference: middle")).toMatch(/both paths are equal/);
    // Three waves out, at the zero of slits a third as wide as their gap.
    expect(say("interference: missing")).toMatch(/3 wavelengths.*slits this wide send almost no/);
    // β = π x 0.08 x 10.1/(2000 x 633e-6) = 2.005, so sin²β/β² = 0.205 of the light.
    expect(say("interference: dim")).toMatch(/almost in step, but slits this wide send less light/);
    // λ = 0.4 m: the hyperbola 0.1 √(1 + 16/(0.75² − 0.1²)) = 0.547 m.
    expect(say("interference: speakers")).toMatch(/first 0\.547 m.*quiet/);
    // Speakers 0.1 m apart never make a path 0.2 m longer.
    expect(say("interference: one speaker")).toMatch(/cancel nowhere.*partly add up/);
    const [dark, place] = marked("interference: default") as [number[], number[]];
    expect(Math.abs(dark[0]! - 2.532)).toBeLessThan(0.05); // the nearest calculated point
    expect(place[0]).toBe(5);
  });
  it("monetary policy", () => {
    // One point is worth 20 + 30 = 50: AD 870 -> 920, on the slope of AS Y = 500 + 5P.
    expect(say("monetary-policy: default")).toMatch(
      /5% to 4%.*\$50 billion more.*\$935 billion to \$960 billion.*87 to 92.*2\.4%/,
    );
    expect(marked("monetary-policy: default")).toEqual([
      [935, 87],
      [960, 92],
      [400, 5], // the same two moments in the money market
      [420, 4],
    ]);
    expect(say("monetary-policy: closes")).toMatch(/2\.4%.*gap is closed/);
    expect(say("monetary-policy: floor")).toMatch(/can't go below 0%/);
    expect(say("monetary-policy: trap")).toMatch(/already 0%.*nobody spends more/);
    expect(say("monetary-policy: worried")).toMatch(/nobody reacts/);
    expect(say("monetary-policy: unmoved")).toMatch(
      /dearer, but nobody reacts.*only works through/,
    );
    expect(say("monetary-policy: shy")).toMatch(/\$20 billion more.*Even a rate of 0%/);
    expect(say("monetary-policy: too hot")).toMatch(/dearer.*7% to close the inflationary gap/);
    const r = run("monetary-policy: money");
    const market = kitModule(r).charts(r)[1]!;
    expect(market.title).toMatch(/money/i);
    expect(market.data.length).toBeGreaterThanOrEqual(3);
  });
  it("conditional probability", () => {
    // 0.009 / (0.009 + 0.0891) = 9.17%.
    expect(say("probability: default")).toMatch(/1% to 9\.17%.*98 test positive, and 9 of/);
    expect(say("probability: useless")).toMatch(/changes nothing.*independent/);
    // 18 of the 40 in B, against 30 of all 80.
    expect(say("probability: table")).toMatch(/37\.5% to 45%.*40 people.*18/);
    // 0.005 / (0.005 + 0.006 + 0.01) = 23.8%, and 0.01 / 0.021 = 47.6%.
    expect(say("probability: three")).toMatch(/50% to 23\.8%.*source is now 3.*20%.*47\.6%/);
    // 0.1 x 0.9 = 0.9 x 0.1.
    expect(say("probability: even")).toMatch(/90 of those.*as many false alarms as real/);
    // In 100,000 people: 10 ill, 9 of them found, and 10 false alarms.
    expect(say("probability: rare")).toMatch(/Of 100,000 people, about 19 .*and 9 of those/);
    // Only 10% are healthy, so they aren't "so common".
    expect(say("probability: bad")).toMatch(/\. The false alarms outnumber the real cases/);
    // The counts typed in, not those of the picture's 1,000.
    expect(say("probability: many")).toMatch(/4,000 people.*1,800 of them/);
    // 0.01/0.02 = 50% again, though sources 2 and 3 move.
    expect(say("probability: one unmoved")).toMatch(/source 1 at 50%.*is still 1/);
    // 0.3 x 0.02 = 0.2 x 0.03, each 0.006 of 0.017.
    expect(say("probability: shared")).toMatch(/Sources 2 and 3 are.*35\.3% each/);
  });
});

describe("shared resources, the Phillips curve, expected value and sampling", () => {
  it("a shared sea", () => {
    // 8000/(2000 x 1%) = 400 t; 0.4/0.01 x (1 - 0.4) = 24 boats; half of them leave 700 t.
    expect(say("commons: default")).toMatch(
      /24 boats, with 400 t.*With only 12 boats.*700 t.*\$72,000/,
    );
    expect(say("commons: limit")).toMatch(/12 boats fish instead of 24.*700 t.*400 t.*the most/);
    expect(say("commons: loose")).toMatch(/30 boats changes nothing.*only 24 boats/);
    expect(say("commons: closed")).toMatch(/keeps every boat away.*all 1000 t.*With 12 boats/);
    // 19,000 a boat: worth it only above 950 t, so 2 boats, and one boat would be best.
    expect(say("commons: few come")).toMatch(
      /hardly run low.*2 boats, with 950 t.*With only 1 boat /,
    );
    // 5 boats leave 875 t and earn 5 x (17,500 - 8000); 18 leave 550 t: 18 x (11,000 - 8000).
    expect(say("commons: few")).toMatch(/\$47,500 a year.*More boats.*\$72,000, with 12/);
    expect(say("commons: many")).toMatch(/\$54,000 a year.*Fewer boats/);
    expect(say("commons: tax")).toMatch(/tax of \$6000 a boat.*12 boats fish/);
    expect(say("commons: dear boats")).toMatch(/^Fishing doesn't pay here/);
  });

  it("the Phillips curve", () => {
    expect(say("phillips: default")).toMatch(/5% to 3%.*2% to 4%.*back at 5% with inflation of 4%/);
    expect(say("phillips: cut")).toMatch(/^Lower inflation costs jobs.*5% to 7%.*2% to 0%/);
    expect(say("phillips: falling")).toMatch(/2% to −2%.*inflation of −2%/);
    expect(say("phillips: stay")).toMatch(/nothing to trade/);
    expect(say("phillips: flat")).toMatch(/^With a flat curve.*stays at 2%/);
    expect(say("phillips: cost")).toMatch(/both get worse.*5% to 7%.*2% to 4%.*stagflation/);
    expect(say("phillips: cost, same jobs")).toMatch(/whole curve: unemployment stays.*2% to 6%/);
    expect(say("phillips: along")).toMatch(/^Costs haven't risen.*5% to 7%.*2% to 0%/);
    expect(say("phillips: no cost")).toMatch(/^Nothing has changed/);
  });

  it("a game of chance", () => {
    expect(say("expected-value: default")).toMatch(/worth \$2\.35.*costs \$3, so you lose \$0\.65/);
    expect(say("expected-value: fair")).toMatch(/^This game is fair.*\$2\.35/);
    expect(say("expected-value: good")).toMatch(/^This game is worth playing.*gain \$0\.35/);
  });

  it("choosing whom to ask", () => {
    expect(say("sampling: default")).toMatch(/at random\..*the truth is 8\..*stratified sample it/);
    expect(say("sampling: stratified")).toMatch(/simple random sample it would be/);
    expect(say("sampling: convenience")).toMatch(/speak badly.*starting with the youngest/);
    expect(say("sampling: quota saved")).toMatch(/the truth is 8\. Nothing pulls/);
    expect(say("sampling: quota, many")).toMatch(/run out/);
    expect(say("sampling: small")).toMatch(/only roughly/);
    expect(say("sampling: quota")).toMatch(/right number from each year, but/);
    // Nothing to tell the students apart: they are all like the youngest, who sleep 9 hours.
    expect(say("sampling: same")).toMatch(/all of them sleep 9 hours/);
    expect(say("sampling: alike")).toMatch(/9 hours, and the truth is 9\. Nothing pulls/);
  });
});

describe("electric fields", () => {
  it("says where the field of two charges is zero", () => {
    // Distances as the roots of the charges: 2 to 1.
    expect(say("charges: default")).toMatch(/^The field is zero between.*4 cm.*smaller.*apart/);
    expect(say("charges: opposite")).toMatch(/outside.*beyond charge 2 and 12 cm.*together/);
    expect(say("charges: small first")).toMatch(/beyond charge 1 and 6 cm/);
    expect(say("charges: equal")).toMatch(/3 cm from charge 1.*halfway/);
    expect(say("charges: dipole")).toMatch(/zero nowhere.*equal and opposite/);
    expect(marked("charges: default")).toHaveLength(1);
    expect(marked("charges: dipole")).toHaveLength(0);
  });
  it("breaks the field's line at each charge", () => {
    const [chart] = KIT["physics.foundations.charges"].charts(run("charges: default") as never);
    const y = (chart!.data[0] as { y: (number | null)[] }).y;
    expect(y.filter((v) => v === null)).toHaveLength(2);
  });
  it("shows 0, not rounding, where the field is zero", () => {
    const at = run("charges: at the zero") as KitResponses["physics.foundations.charges"];
    expect(atPoint(at)).toMatchObject({ field: [0, 0], strength: 0 });
    expect(atPoint(at).potential).toBeGreaterThan(0);
  });
  it("leaves out a zero that is too far for the graph, and says so", () => {
    const [chart] = KIT["physics.foundations.charges"].charts(run("charges: far zero") as never);
    expect(chart!.data).toHaveLength(1);
    expect(chart!.note).toMatch(/too far away for this graph/);
    expect(marked("charges: far zero")).toHaveLength(0);
  });
  it("says that forces cancel only where they do", () => {
    expect(say("deflection: weak")).toMatch(/too weak to bend it much/);
    expect(say("deflection: nearly")).toMatch(/almost cancel.*333\.?\d* mT/);
  });
  it("says whether the particle gets through", () => {
    expect(say("deflection: default")).toMatch(
      /^The electron gets through, bent 0\.79\d* cm up.*14\.8°.*positive plate.*0\.5 mT into/,
    );
    expect(say("deflection: hits")).toMatch(/^The electron doesn't get through.*top plate after/);
    expect(say("deflection: down")).toMatch(/hits the bottom plate/);
    expect(say("deflection: straight")).toMatch(/straight line.*cancel.*v = E ÷ B/);
    expect(say("deflection: off")).toMatch(/no field to push it/);
    expect(say("deflection: proton")).toMatch(/cm down.*positive, so.*negative plate/);
    expect(say("deflection: circle")).toMatch(/turns without getting faster/);
    expect(say("deflection: bent back")).toMatch(/magnetic force is the stronger/);
  });
});

describe("fiscal policy, market power, inverse normal and refraction", () => {
  it("fiscal policy", () => {
    // Half of the 40 becomes output on the sloping part: 5/(5 + 5).
    expect(say("fiscal-policy: default")).toMatch(
      /\$935 billion to \$955 billion.*87 to 91.*deficit of \$45 billion.*spend \$130 billion more/,
    );
    expect(marked("fiscal-policy: default")).toEqual([
      [935, 87],
      [955, 91],
    ]);
    // 1/(0.1 + 0.25 + 0.15) = 2, so half as much closes the gap.
    expect(say("fiscal-policy: closes")).toMatch(/spends \$65 billion more.*That closes the gap/);
    expect(say("fiscal-policy: tax cut")).toMatch(/would also have to spend \$103 billion more\.$/);
    expect(say("fiscal-policy: cut")).toMatch(/cut its spending by \$50 billion, not \$30 billion/);
    expect(say("fiscal-policy: crowded out")).toMatch(/firms invest \$40 billion less.*stays at/);
    // Taxes up by 120 against spending of 40 more: borrowing falls by 80, and half of that is invested.
    expect(say("fiscal-policy: crowded in")).toMatch(/invest \$40 billion more\. That makes up/);
    expect(say("fiscal-policy: no gap before")).toMatch(/Without the extra spending there would/);
    expect(say("fiscal-policy: far above")).toMatch(/Even spending nothing at all/);
  });
  it("market power", () => {
    // MR = 20 - 0.24Q meets MC = 4 + 0.08Q at 50; demand meets MC at 80.
    expect(marked("market-power: default")[0]).toEqual([50, 14]);
    expect(marked("market-power: default")[1]![0]).toBeCloseTo(80, 9);
    expect(marked("market-power: default")[1]![1]).toBeCloseTo(10.4, 9);
    expect(say("market-power: limit")).toMatch(/sells 75 units a day at \$11 each.*\$100 a day/);
    expect(say("market-power: low limit")).toMatch(/shortage.*close in the long run/);
    expect(say("market-power: useless limit")).toMatch(/limit of \$15 changes nothing/);
    // P = MC at Q = 100 for a price of 12.
    expect(say("market-power: farm")).toMatch(/can't set the price.*100 units.*enter/);
    expect(say("market-power: farm later")).toMatch(/lowest average cost.*normal profit/);
    expect(say("market-power: brand later")).toMatch(/Rivals took buyers away/);
    expect(say("market-power: stopped")).toMatch(/makes nothing.*fixed costs, \$200 a day/);
  });
  it("inverse normal", () => {
    expect(say("inverse-normal: default")).toMatch(/^90% of the values are below 180\..*1\.28/);
    expect(say("inverse-normal: half")).toMatch(/^Half of the values are below 170, the mean/);
    expect(say("inverse-normal: middle")).toMatch(/middle 95%.*154 and 186.*1\.96.*2\.5%/);
    expect(say("inverse-normal: mean")).toMatch(/^The mean must be 170\./);
    expect(say("inverse-normal: both")).toMatch(
      /^The mean is 171 and the standard deviation is 8\.54/,
    );
    expect(marked("inverse-normal: middle")).toHaveLength(2);
  });
  it("refraction", () => {
    expect(say("refraction: default")).toMatch(/towards the normal, from 40° to 25\.4°.*4\.6%/);
    expect(say("refraction: head-on")).toMatch(
      /straight on, because it meets the boundary head-on/,
    );
    // sin C = 1/1.5.
    expect(say("refraction: out")).toMatch(/away from the normal, from 30° to 48\.6°.*From 41\.8°/);
    expect(say("refraction: trapped")).toMatch(/^None of it gets through.*41\.8°.*50°/);
    expect(marked("refraction: trapped")).toHaveLength(0);
  });
});

describe("greenhouse, energy levels, gold foil, fission and stars", () => {
  it("greenhouse", () => {
    // 238 W/m² absorbed; 39% of the ground's infrared comes back.
    expect(say("greenhouse: default")).toMatch(/warms.*288 K.*255 K \(−19 °C\).*33\.5 K warmer/);
    expect(say("greenhouse: no gases")).toMatch(/^The ground cools.*straight to space/);
    expect(marked("greenhouse: default")[0]![1]).toBeCloseTo(288, 1); // the curve is still 0.1 K short
  });
  it("energy levels", () => {
    // 13.606 × (1/4 − 1/9) = 1.89 eV.
    expect(say("energy-levels: default")).toMatch(/gives off.*1\.89 eV.*656 nm: red light/);
    expect(say("energy-levels: up")).toMatch(/exactly 2\.86 eV arrives.*434 nm: violet/);
    expect(say("energy-levels: ultraviolet")).toMatch(/122 nm: ultraviolet, which nobody can see/);
    expect(marked("energy-levels: default").map(([n]) => n)).toEqual([3, 2]);
  });
  it("gold foil", () => {
    // 2 × 79 × 1.44 ÷ 5 = 45.5 fm.
    expect(say("gold-foil: head-on")).toMatch(/stops 45\.5 fm.*straight back/);
    expect(say("gold-foil: default")).toMatch(/turned back, by 97\.4°/);
    expect(say("gold-foil: aside")).toMatch(/turned aside by 41\.5°/);
    expect(say("gold-foil: light")).toMatch(/almost straight on/);
    expect(say("gold-foil: touches")).toMatch(/strong nuclear force/);
    expect(marked("gold-foil: touches")).toHaveLength(0);
  });
  it("fission", () => {
    // 2.5 × 0.8 × 0.75 × 0.8 = 1.2, and 1 − 1/1.6 = 37.5%.
    expect(say("fission: default")).toMatch(/1\.2 on average.*grows.*37\.5%/);
    expect(say("fission: steady")).toMatch(/steady: that is how a reactor runs/);
    expect(say("fission: fast")).toMatch(/needs a moderator/);
    expect(say("fission: small")).toMatch(/Even without control rods/);
    // 100 × 1.0128¹² = 116.
    expect(say("fission: unlucky")).toMatch(
      /grows.*have become 60 here, by chance: the average is 116/,
    );
    expect(say("fission: default")).not.toMatch(/by chance/); // grows, and has grown
  });
  it("stars", () => {
    expect(say("stars: default")).toMatch(/main sequence.*as large as the Sun.*32\.6 light years/);
    // √100000 × (5772/3600)² = 813.
    expect(say("stars: betelgeuse")).toMatch(/^This is a supergiant.*813 times/);
    expect(say("stars: sirius b")).toMatch(/^This is a white dwarf/);
    expect(say("stars: odd")).toMatch(/not a common kind/);
    expect(marked("stars: default")[0]).toEqual([5772, 1]);
  });
});

describe("rotation, relativity, thermodynamics, induction and quantum physics", () => {
  it("rotation", () => {
    // a = 9.81 sin 20° ÷ 1.4 = 2.397: √(8 ÷ 2.397) = 1.83 s and √(2 × 2.397 × 4) = 4.38 m/s.
    expect(say("rotation: default")).toMatch(/1\.83 s.*4\.38 m\/s.*5\.18 m\/s.*29%/);
    // Torque 0.8 N m for 2 s on 0.32 kg m²: 5 rad/s, then 0.32 ÷ 0.48 of it.
    expect(say("rotation: axle")).toMatch(/5 rad\/s.*3\.33 rad\/s.*stays 1\.6/);
    expect(marked("rotation: axle").map(([, w]) => Number(Number(w).toFixed(3)))).toEqual([
      5, 3.333,
    ]);
  });
  it("relativity", () => {
    // γ = 1 ÷ 0.6: 10 years outside, 6 on board, and 8 light years become 4.8.
    expect(say("relativity: default")).toMatch(/10 years.*6 years.*4\.8 light years/);
    expect(say("relativity: muon")).toMatch(/33\.5 µs.*3\.35 µs.*21\.8%/);
    expect(marked("relativity: default")[0]).toEqual([8, 10]);
  });
  it("thermodynamics", () => {
    // W = 100 kPa × 10 litres, ΔU = 3/2 of that, so 2 parts of 5 become work.
    expect(say("thermodynamics: default")).toMatch(/^40%.*1000 J of 2500 J.*1500 J/);
    expect(say("thermodynamics: carnot")).toMatch(/^50%.*300 K/);
    expect(say("thermodynamics: free")).toMatch(/no heat and no work.*2\.31 J\/K/);
  });
  it("induction", () => {
    // BvL = 0.5 × 3 × 0.4; NBA2πf = 50 × 0.5 × 0.01 × 6.283; NΔBA ÷ Δt = 0.25 ÷ 0.2.
    expect(say("induction: default")).toMatch(/0\.6 V.*0\.3 A anticlockwise.*0\.06 N/);
    expect(say("induction: coil")).toMatch(/1\.57 V.*−1\.57 V/);
    expect(say("induction: change")).toMatch(/1\.25 V/);
  });
  it("quantum physics", () => {
    // 1240 ÷ 400 = 3.1 eV, less 2.3; 20 + 2.43 pm; sin θ = 0.167 ÷ 0.215.
    expect(say("quantum: default")).toMatch(/3\.1 eV.*2\.3 eV.*0\.8 eV/);
    expect(say("quantum: compton")).toMatch(/6\.71 keV.*20 pm to 22\.43 pm/);
    expect(say("quantum: electrons")).toMatch(/0\.167 nm.*50\.9°/);
    expect(say("quantum: red")).not.toMatch(/undefined|NaN/);
  });
});

describe("a list of numbers", () => {
  const limits = { min: 3, max: 5 };
  it("reads numbers however they are separated", () => {
    expect(readList("1, 2;3\n4  -5.5e1", limits)).toEqual({
      values: [1, 2, 3, 4, -55],
      error: null,
    });
  });
  it("says which value is wrong, or how many are missing", () => {
    expect(readList("1, 2, x", limits).error).toBe('Value 3 ("x") is not a decimal number');
    expect(readList("1 0x10 3", limits).error).toMatch(/^Value 2/);
    expect(readList("1 1e999 3", limits).error).toMatch(/^Value 2/);
    expect(readList("1 2", limits).error).toBe("Enter at least 3 values");
    expect(readList("1 2 3 4 5 6", limits).error).toBe("At most 5 values");
  });
});
