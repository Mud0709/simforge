/**
 * Writes public/starting/<model id>.json: the run each page shows before anyone presses Run.
 *
 * It opens every page in a browser, presses its run button on the default settings and keeps
 * the request and the server's answer, so the defaults live in one place: the page's own form.
 *
 *   make dev                                    (in another terminal)
 *   node scripts/starting-runs.mjs              every page
 *   node scripts/starting-runs.mjs economy.ad_as   only these models
 *
 * A new page: add its model id, address and run button to PAGES, call `useStartingRun` in its
 * lab, run this with the model id, and commit the file.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { PAGES } from "./starting-pages.mjs";

const OUT = fileURLToPath(new URL("../public/starting/", import.meta.url));
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const only = process.argv.slice(2);
const pages = PAGES.filter((p) => only.length === 0 || only.includes(p.model));
await mkdir(OUT, { recursive: true });
const readJson = async (name) => {
  try {
    return JSON.parse(await readFile(`${OUT}${name}.json`, "utf8"));
  } catch {
    return null;
  }
};

// A machine whose browser sits elsewhere names it: CHROMIUM=/path/to/chromium.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const samples = (await readJson("samples")) ?? {};
let failed = 0;
for (const { model, path, button, sample } of pages) {
  const page = await browser.newPage();
  // The page must run its form, not show the file this script is about to replace.
  await page.route("**/starting/*.json", (r) => r.fulfill({ status: 404 }));
  try {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    if (sample) {
      const profiled = page.waitForResponse((r) => r.url().endsWith("/quant/datasets/profile"));
      await page.getByRole("button", { name: "Use the sample" }).click();
      const profile = await (await profiled).json();
      samples[sample] = {
        sha256: profile.dataset.sha256,
        columns: profile.columns.map((c) => c.name),
      };
    }
    const answered = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        (model === "quant.dataset_profile" || !r.url().endsWith("/profile")),
      { timeout: 120_000 },
    );
    await page.getByRole("button", { name: button, exact: true }).click();
    const res = await answered;
    const response = await res.json();
    if (!res.ok() || response.model?.id !== model)
      throw new Error(`${res.status()} ${JSON.stringify(response).slice(0, 300)}`);
    const before = await readJson(model);
    const same = before?.response.metadata.output_digest === response.metadata.output_digest;
    const request = res.request().postDataJSON();
    if (model === "quant.dataset_profile")
      samples[request.source.sample_id] = {
        sha256: response.dataset.sha256,
        columns: response.columns.map((c) => c.name),
      };
    if (same && JSON.stringify(before.request) === JSON.stringify(request)) {
      console.log(`${model}: unchanged`);
      continue;
    }
    response.metadata = {
      ...response.metadata,
      run_id: "starting-run",
      experiment_saved: false,
    };
    const url = new URL(res.url()).pathname;
    const text = JSON.stringify({ url, request, response });
    await writeFile(`${OUT}${model}.json`, `${text}\n`);
    console.log(`${model}: written, ${Math.round(text.length / 1024)} KB`);
  } catch (err) {
    failed += 1;
    console.error(`${model}: FAILED ${err.message}`);
  } finally {
    await page.close();
  }
}
await writeFile(`${OUT}samples.json`, `${JSON.stringify(samples, null, 2)}\n`);
await browser.close();
process.exit(failed ? 1 : 0);
