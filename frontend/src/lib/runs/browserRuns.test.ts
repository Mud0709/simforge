import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LoggedRun } from "@/lib/api/client";
import {
  MAX_RUNS,
  RUNS_KEY,
  exportLink,
  findRun,
  keepRun,
  labelRun,
  listRuns,
  removeRun,
} from "./browserRuns";

const run = (id: string, over: Partial<LoggedRun> = {}): LoggedRun => ({
  run_id: id,
  model_id: "physics.projectile",
  model_version: "1.0.0",
  created_at: "2026-12-23T10:00:00+00:00",
  input_hash: "h",
  inputs: { a: 1 },
  summary: {},
  environment: {},
  record_version: 2,
  lab: "physics",
  headline: "Range 10 m",
  replay_needs_file: false,
  ...over,
});
const keep = (id: string, over: Partial<LoggedRun> = {}) => keepRun(JSON.stringify(run(id, over)));
const ids = (runs: LoggedRun[]) => runs.map((r) => r.run_id);

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("runs kept in this browser", () => {
  it("lists newest first, by lab and by page", () => {
    ["1", "2", "3"].forEach((id) => keep(id));
    keep("4", { lab: "quant" });
    expect(ids(listRuns())).toEqual(["4", "3", "2", "1"]);
    expect(ids(listRuns({ lab: "physics", limit: 2, offset: 1 }))).toEqual(["2", "1"]);
    expect(findRun("2")?.run.run_id).toBe("2");
    expect(findRun("9")).toBeNull();
  });

  it("removes one run and leaves the others as they were", () => {
    ["1", "2", "3"].forEach((id) => keep(id));
    labelRun("3", { name: "mine" });
    expect(removeRun("2")).toBe(true);
    expect(ids(listRuns())).toEqual(["3", "1"]);
    expect(findRun("3")).toMatchObject({ text: JSON.stringify(run("3")), run: { name: "mine" } });
    expect(removeRun("2")).toBe(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(removeRun("1")).toBe(false);
    expect(findRun("1")).not.toBeNull();
  });

  it("drops the oldest run past the limit", () => {
    for (let i = 0; i <= MAX_RUNS; i++) keep(String(i));
    expect(listRuns({ limit: 1000 })).toHaveLength(MAX_RUNS);
    expect(findRun("0")).toBeNull();
  });

  it("drops runs that nobody named first", () => {
    keep("named");
    labelRun("named", { name: "for my IA" });
    for (let i = 0; i < MAX_RUNS; i++) keep(String(i));
    expect(findRun("named")).not.toBeNull();
    expect(findRun("0")).toBeNull();
  });

  it("changes only the labels it is given", () => {
    keep("1");
    labelRun("1", { name: "old", note: "kept" });
    expect(labelRun("1", { name: "new" })).toMatchObject({ name: "new", note: "kept" });
    expect(labelRun("1", { name: "" })?.name).toBeNull();
    expect(findRun("1")?.run).toMatchObject({ name: null, note: "kept", inputs: { a: 1 } });
    expect(labelRun("9", { name: "x" })).toBeNull();
  });

  it("makes room when storage is full, keeping the newest", () => {
    ["1", "2", "3", "4"].forEach((id) => keep(id));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k, v) {
      if ((JSON.parse(v) as unknown[]).length > 3) throw new DOMException("", "QuotaExceededError");
      real.call(this, k, v);
    });
    expect(keep("5")).toBe(true);
    expect(ids(listRuns())).toEqual(["5", "4", "3"]);
  });

  it("says so when the browser refuses, and survives damaged storage", () => {
    localStorage.setItem(RUNS_KEY, "{not json");
    expect(listRuns()).toEqual([]);
    localStorage.setItem(
      RUNS_KEY,
      JSON.stringify([
        null,
        3,
        { text: "{" },
        { text: JSON.stringify(run("1")), name: null, note: null },
      ]),
    );
    expect(ids(listRuns())).toEqual(["1"]);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("", "SecurityError");
    });
    expect(keep("2")).toBe(false);
  });

  it("returns the server's text unchanged, so 1.0 stays 1.0 and the hash still matches", () => {
    const text = JSON.stringify(run("1")).replace('{"a":1}', '{"a":1.0}');
    keepRun(text);
    labelRun("1", { name: "named" });
    expect(findRun("1")?.text).toBe(text);
  });

  it("exports the same file shape as the server", () => {
    const text = decodeURIComponent(exportLink(run("1")).split(",").slice(1).join(","));
    expect(JSON.parse(text)).toMatchObject({ export_version: 1, record: { run_id: "1" } });
  });
});
