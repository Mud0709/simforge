import { listNames, parseNames } from "./names";

describe("parseNames", () => {
  it("splits on commas and new lines and drops blanks", () => {
    expect(parseNames(" a, b\n\nc ,")).toEqual(["a", "b", "c"]);
  });

  it("keeps a known column whose name holds a comma, alone or in a list", () => {
    const known = ["year", "GDP, US$", "CPI, index, 2015"];
    expect(parseNames("GDP, US$", known)).toEqual(["GDP, US$"]);
    expect(parseNames("year, GDP, US$, CPI, index, 2015", known)).toEqual(known.slice(0, 3));
    expect(parseNames("GDP, US$\nyear", known)).toEqual(["GDP, US$", "year"]);
  });

  it("prefers the separate columns when both readings exist", () => {
    expect(parseNames("a,b", ["a", "b"])).toEqual(["a", "b"]);
  });

  it("reads quoted names, for columns a recipe has renamed", () => {
    expect(parseNames('"GDP, US$", year')).toEqual(["GDP, US$", "year"]);
    expect(parseNames('x, "5"" pipe, steel"')).toEqual(["x", '5" pipe, steel']);
  });

  it("leaves a lone quote and unknown names alone", () => {
    expect(parseNames('5" pipe, nope', ["year"])).toEqual(['5" pipe', "nope"]);
  });
});

describe("listNames", () => {
  it("writes a list that parseNames reads back to the same names", () => {
    const names = ["year", "GDP, US$", 'a "b", c'];
    expect(listNames(names)).toBe('year, "GDP, US$", "a ""b"", c"');
    expect(parseNames(listNames(names))).toEqual(names);
  });
});
