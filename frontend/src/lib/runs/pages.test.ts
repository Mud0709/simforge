import { existsSync } from "node:fs";
import { join } from "node:path";

import { MENUS } from "../nav/menus";
import { PAGES, reopenLink } from "./pages";

/** Every page a link can lead to must exist, or the link is a 404. */
const pageExists = (href: string) =>
  existsSync(join(process.cwd(), "src/app", href.split("?")[0]!, "page.tsx"));

describe("the pages behind the links", () => {
  it("every menu link has a page", () => {
    const hrefs = MENUS.flatMap((m) =>
      m.groups.flatMap((g) => g.links.map((l) => l.href.split("#")[0]!)),
    );
    expect(hrefs.filter((h) => !pageExists(h))).toEqual([]);
  });

  it("every model has a page", () => {
    expect(Object.entries(PAGES).filter(([, page]) => !pageExists(page))).toEqual([]);
  });
});

describe("reopenLink", () => {
  it("reopens each sweep on its own drag law's best-angle page", () => {
    expect(reopenLink("physics.projectile.angle_sweep", "r1")).toBe(
      "/physics/projectile/best-angle?run=r1",
    );
    expect(reopenLink("physics.projectile.quadratic_angle_sweep", "r2")).toBe(
      "/physics/projectile/quadratic-drag/best-angle?run=r2",
    );
  });

  it("reopens each backtesting run on its own page", () => {
    expect(reopenLink("quant.backtest.run", "r4")).toBe("/quant/backtest?run=r4");
    expect(reopenLink("quant.backtest.walk_forward", "r5")).toBe(
      "/quant/backtest/out-of-sample?run=r5",
    );
    expect(reopenLink("quant.backtest.walk_forward.coverage", "r6")).toBe(
      "/quant/backtest/sharpe-coverage?run=r6",
    );
    expect(reopenLink("quant.backtest.overfit", "r7")).toBe("/quant/overfitting?run=r7");
  });

  it("has no link for a model SimForge does not have", () => {
    expect(reopenLink("physics.unknown", "r3")).toBeNull();
  });
});

describe("reopenLink: the oscillator (roadmap 2.3, D15)", () => {
  it("reopens an oscillator run on its own page", () => {
    expect(reopenLink("physics.oscillator", "r4")).toBe("/physics/oscillator?run=r4");
  });
});

describe("reopenLink: collisions (roadmap 4.2, D11)", () => {
  it("reopens a line run and a discs run each on its own page", () => {
    expect(reopenLink("physics.collisions.line", "r5")).toBe("/physics/collisions?run=r5");
    expect(reopenLink("physics.collisions.discs", "r6")).toBe("/physics/collisions/discs?run=r6");
  });
});

describe("reopenLink: the hard-disc gas (roadmap 4.5)", () => {
  it("reopens a gas run on /physics/gas", () => {
    expect(reopenLink("physics.kinetic.gas", "r7")).toBe("/physics/gas?run=r7");
  });
});
describe("reopenLink: the long-run orbit integrators (roadmap 4.4, slice 3)", () => {
  it("reopens an integrator-comparison run on its own page, not the two-body page", () => {
    expect(reopenLink("physics.orbits.integrators", "r7")).toBe(
      "/physics/orbits/integrators?run=r7",
    );
    expect(reopenLink("physics.orbits.two_body", "r8")).toBe("/physics/orbits?run=r8");
  });
});
