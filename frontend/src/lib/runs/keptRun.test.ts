import { arrive, canComeBack, forgetKept, keep, keptRun, keptSpeed } from "./keptRun";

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

  it("is still there after a reload or Back, but not when a link opens the page", () => {
    keep({ run: "one" });
    arrive(); // what the page does as the browser loads it
    expect(keptRun()).toBe("one");
    go("/physics/gas");
    arrive();
    keep({ run: "gas" });
    go("/physics/pendulum");
    window.dispatchEvent(new PopStateEvent("popstate"));
    arrive();
    expect(keptRun()).toBe("one");
    go("/physics/gas"); // a link this time
    arrive();
    expect(keptRun()).toBeNull();
  });

  it("remembers the last 12 pages", () => {
    for (let i = 0; i < 13; i++) {
      go(`/page-${i}`);
      keep({ run: `${i}` });
    }
    go("/page-0");
    expect(keptRun()).toBeNull();
    go("/page-1");
    expect(keptRun()).toBe("1");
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

  it("leaves out the Quant Lab pages", () => {
    expect(canComeBack("quant.backtest")).toBe(false);
    expect(canComeBack("quant.foundations.regression")).toBe(true);
    expect(canComeBack("physics.projectile")).toBe(true);
  });
});
