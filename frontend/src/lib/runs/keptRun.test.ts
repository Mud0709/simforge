import { canComeBack, forgetKept, forgetOtherPages, keep, keptRun, keptSpeed } from "./keptRun";

const go = (url: string) => window.history.replaceState({}, "", url);
const speed = { rate: 0.5, picked: true };

describe("what a page keeps for a reload", () => {
  beforeEach(() => go("/physics/pendulum"));

  it("keeps the last run and the speed together, for this page only", () => {
    keep({ run: "one" });
    keep({ speed });
    keep({ run: "two" });
    expect([keptRun(), keptSpeed()]).toEqual(["two", speed]);
    go("/physics/gas");
    expect([keptRun(), keptSpeed()]).toEqual([null, null]);
  });

  it("is still there after a reload of the page, but not after a visit to another", () => {
    keep({ run: "one" });
    forgetOtherPages(); // what the page does as it loads
    expect(keptRun()).toBe("one");
    go("/physics/gas");
    forgetOtherPages();
    go("/physics/pendulum");
    expect(keptRun()).toBeNull();
  });

  it("does not put a kept run in place of a saved run that the address asks for", () => {
    keep({ run: "one" });
    go("/physics/pendulum?run=asked");
    expect(keptRun()).toBeNull();
    keep({ run: "newer" });
    expect(keptRun()).toBe("newer");
  });

  it("forgets on request, and survives a damaged note", () => {
    keep({ run: "one" });
    forgetKept();
    expect(keptRun()).toBeNull();
    sessionStorage.setItem("simforge.page", "{");
    expect(keptRun()).toBeNull();
  });

  it("leaves out the Quant pages that read a table", () => {
    expect(canComeBack("quant.backtest")).toBe(false);
    expect(canComeBack("quant.foundations.regression")).toBe(true);
    expect(canComeBack("physics.projectile")).toBe(true);
  });
});
