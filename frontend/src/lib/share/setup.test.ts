import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ModelResponse } from "@/lib/api/client";
import { inputFields } from "@/lib/reference/compare";
import { canComeBack } from "@/lib/runs/keptRun";
import { MAX_LINK, readSetup, runPath, unflatten, writeSetup } from "./setup";

const code = (value: unknown) =>
  btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

const runs = readdirSync("public/starting")
  .filter((f) => f !== "samples.json")
  .map((f) => {
    const file = JSON.parse(readFileSync(`public/starting/${f}`, "utf8")) as {
      response?: ModelResponse;
    };
    return [f.replace(".json", ""), file.response] as const;
  })
  .filter((r): r is [string, ModelResponse] => r[1] !== undefined);

describe("a link that carries settings", () => {
  it.each(runs.filter(([id]) => canComeBack(id)))("brings back the inputs of %s", (id, run) => {
    const path = runPath(run)!;
    expect(path.length).toBeLessThan(MAX_LINK);
    const setup = readSetup(new URL(path, "https://x.test").searchParams.get("setup")!)!;
    expect(setup.model).toBe(id);
    expect(setup.inputs).toEqual(unflatten(inputFields(run)));
  });

  it.each(runs.filter(([id]) => !canComeBack(id)))(
    "has no link for %s, which needs a table",
    (_, run) => {
      expect(runPath(run)).toBeNull();
    },
  );

  const model = "physics.collisions.pi";
  it("keeps letters outside ASCII", () => {
    const setup = { model, inputs: { note: "θ₀ = 5°" } };
    expect(readSetup(writeSetup(setup))).toEqual(setup);
  });

  it.each([
    ["not base64", "%%%"],
    ["not JSON", btoa("hello")],
    ["cut short", code([model, { digits: 3 }]).slice(0, -6)],
    ["another shape", code({ model, inputs: {} })],
    ["an unknown model", code(["no.such.model", {}])],
    ["a name every object has", code(["constructor", {}])],
    ["inputs that are a list", code([model, [1]])],
    ["a number JSON can't hold", btoa(`["${model}",{"digits":1e999}]`)],
    ["a long text", code([model, { digits: "x".repeat(100) }])],
    ["a reserved name", btoa(`["${model}",{"__proto__":{"digits":1}}]`)],
    ["too deep", code([model, { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } }])],
    ["too many items", code([model, { a: Array.from({ length: 500 }, () => 1) }])],
    ["too long", "A".repeat(MAX_LINK + 1)],
  ])("refuses %s", (_, text) => expect(readSetup(text)).toBeNull());
});
