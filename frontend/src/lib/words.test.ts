import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { WORDS } from "./words";

const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith("page.tsx"))
  .map((f) => readFileSync(join("src/app", f), "utf8"));

describe("WORDS", () => {
  it("has no entry that no page shows", () => {
    const shown = new Set(
      pages.flatMap((p) => /words=\{\[([^\]]*)\]\}/.exec(p)?.[1]?.match(/\w+/g) ?? []),
    );
    expect(Object.keys(WORDS).filter((w) => !shown.has(w))).toEqual([]);
  });
});
