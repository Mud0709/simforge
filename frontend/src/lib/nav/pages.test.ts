import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES, runName } from "@/lib/runs/pages";
import { ECONOMICS, MATHS, PHYSICS } from "./foundations";
import { FEATURED, MENUS, pagesOf } from "./menus";

const source = (href: string) =>
  readFileSync(path.resolve(`src/app${href}/page.tsx`), "utf8").replaceAll(/\s+/g, " ");
const labs = MENUS.slice(0, 3).flatMap(pagesOf);
const ib = [...PHYSICS, ...ECONOMICS, ...MATHS];

describe("the page lists", () => {
  it.each([...labs, ...ib].map((p) => [p.href, p.question] as const))(
    "%s is listed with the question it asks",
    (href, question) => {
      expect(question).toBeTruthy();
      expect(source(href)).toContain(`lead="${question}"`);
    },
  );

  it("features only pages that exist", () => {
    const hrefs = labs.map((l) => l.href);
    for (const href of FEATURED) expect(hrefs).toContain(href);
  });

  it("names every saved run by its page, never by its id", () => {
    for (const id of Object.keys(PAGES)) expect(runName(id), id).not.toBe(id);
    expect(runName("quant.data.clean")).toBe("Clean");
    expect(runName("gone.model")).toBe("gone.model");
  });
});
