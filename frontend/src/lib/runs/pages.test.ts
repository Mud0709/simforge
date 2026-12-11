import { reopenLink } from "./pages";

describe("reopenLink", () => {
  it("reopens each sweep on its own drag law's page", () => {
    expect(reopenLink("physics.projectile.angle_sweep", "r1")).toBe("/physics/projectile?run=r1");
    expect(reopenLink("physics.projectile.quadratic_angle_sweep", "r2")).toBe(
      "/physics/projectile/quadratic-drag?run=r2",
    );
  });

  it("reopens a backtest on the backtest page", () => {
    expect(reopenLink("quant.backtest.run", "r4")).toBe("/quant/backtest?run=r4");
    expect(reopenLink("quant.backtest.walk_forward", "r5")).toBe("/quant/backtest?run=r5");
    expect(reopenLink("quant.backtest.walk_forward.coverage", "r6")).toBe("/quant/backtest?run=r6");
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
  it("reopens a line run and a discs run on the one collisions page", () => {
    expect(reopenLink("physics.collisions.line", "r5")).toBe("/physics/collisions?run=r5");
    expect(reopenLink("physics.collisions.discs", "r6")).toBe("/physics/collisions?run=r6");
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
