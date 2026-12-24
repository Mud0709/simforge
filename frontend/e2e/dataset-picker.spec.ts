import { expect, test } from "@playwright/test";

import { runAndWait } from "./helpers";

// Changing the data on the page itself: one choice and one press, with the old result on screen
// until the new one is there.
test("switch the data of a backtest without leaving the page", async ({ page }) => {
  await page.goto("/quant/backtest");
  const single = page.getByRole("region", { name: "Backtest a rule" });
  const old = single.getByRole("region", { name: "Key numbers" }).first();
  await expect(old).toBeVisible();
  const before = await old.innerText();

  await single.getByRole("combobox", { name: "Data", exact: true }).selectOption("brent_oil");
  await expect(page.getByTestId("dataset-picked")).toHaveText(
    "Price column: price. Date column: month. The result shown is still from sample: momentum prices.",
  );
  await expect(single.getByLabel(/^Date column/)).toHaveValue("month");
  await expect(old).toContainText(before.split("\n").at(-1)!);

  await runAndWait(page, single.getByRole("button", { name: "Run the backtest" }));
  await expect(page.getByTestId("backtest-metrics")).toContainText("12 a year");
  await expect(page.getByTestId("dataset-picked")).toHaveText(
    "Price column: price. Date column: month.",
  );
});

test("the page lists the samples the server has, under the same names", async ({
  page,
  request,
}) => {
  const samples: { title: string }[] = await (
    await request.get("/api/v1/quant/datasets/samples")
  ).json();
  await page.goto("/quant/series");
  const options = page.getByRole("combobox", { name: "Data", exact: true }).locator("option");
  await expect(options).toHaveCount(samples.length);
  expect((await options.allTextContents()).sort()).toEqual(samples.map((s) => s.title).sort());
});

test("use a file of one's own on the page, and choose when more than one column fits", async ({
  page,
}) => {
  const rows = Array.from({ length: 60 }, (_, i) => {
    const day = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
    return `${day};${(100 + Math.sin(i)).toFixed(3)};${(99 + Math.sin(i)).toFixed(3)}`;
  });
  await page.goto("/quant/backtest");
  const single = page.getByRole("region", { name: "Backtest a rule" });
  await expect(single.getByRole("combobox", { name: "Data", exact: true })).toBeVisible();
  await single.getByLabel("Use my own CSV file").setInputFiles({
    name: "shares.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["day;Close;Adj Close", ...rows].join("\n")),
  });
  await expect(page.getByTestId("backtest-dataset")).toHaveText("shares.csv");
  await expect(page.getByTestId("dataset-picked")).toContainText(
    "Choose the price column: it could be Close, Adj Close. Date column: day.",
  );
  await expect(single.getByLabel(/^Price column/)).toHaveValue("");
  await expect(single.getByRole("button", { name: "Run the backtest" })).toBeDisabled();
  await single.getByLabel(/^Price column/).selectOption("Close");
  await single.getByLabel(/^Lookback/).fill("5");
  await runAndWait(page, single.getByRole("button", { name: "Run the backtest" }));
  await expect(page.getByTestId("backtest-metrics")).toBeVisible();

  // The page that reads files has it too, so its settings can be changed there.
  await single.getByRole("link", { name: "Change how the file is read" }).click();
  await expect(page.getByText("Using shares.csv.")).toBeVisible();
  await expect(page.getByLabel("Delimiter")).toHaveValue("semicolon");
});

test("a saved run on one's own file fills its columns in once the file is chosen", async ({
  page,
  request,
}) => {
  const file = {
    name: "two.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      ["day;b;a", ...Array.from({ length: 40 }, (_, i) => `x${i};${i % 7};${i % 5}`)].join("\n"),
    ),
  };
  const res = await request.post("/api/v1/quant/stats/ols", {
    data: {
      source: { kind: "upload", content_base64: file.buffer.toString("base64") },
      options: { delimiter: "semicolon" },
      response: "b",
      predictors: ["a"],
      save_experiment: true,
    },
  });
  expect(res.ok(), await res.text()).toBe(true);
  const run = (await res.json()).metadata.run_id as string;

  await page.goto(`/quant/regression?run=${run}`);
  await expect(page.getByText(/choose the same file/).first()).toBeVisible();
  await page.getByLabel("Use my own CSV file").setInputFiles(file);
  await expect(page.getByTestId("dataset-picked")).toContainText("the data the saved run used");
  // Its own columns, b on a, and not the guess for a file with two columns of numbers.
  await expect(page.getByLabel(/^Response/)).toHaveValue("b");
  await expect(page.getByRole("checkbox", { name: "a", exact: true })).toBeChecked();
});

test("data chosen on one page is filled in on the next", async ({ page }) => {
  await page.goto("/quant/series");
  await page.getByRole("combobox", { name: "Data", exact: true }).selectOption("monthly_season");
  await expect(page.getByTestId("dataset-picked")).toContainText("Period: 12 months.");
  const links = page.getByRole("navigation", { name: "Main" });
  await links.locator("summary", { hasText: "Quant" }).click();
  await links.getByRole("link", { name: "Forecast", exact: true }).click();
  await expect(page.getByTestId("dataset-picked")).toContainText("Column: value.");
  await expect(page.getByLabel(/^Date column/)).toHaveValue("month");
  await expect(page.getByRole("button", { name: "Forecast", exact: true })).toBeEnabled();
});

test("a saved run brings its own data, also when other data was in use", async ({
  page,
  request,
}) => {
  const res = await request.post("/api/v1/quant/data/explore", {
    data: {
      source: { kind: "sample", sample_id: "lab_measurements" },
      time_column: "date",
      save_experiment: true,
    },
  });
  expect(res.ok(), await res.text()).toBe(true);
  const run = (await res.json()).metadata.run_id as string;
  const data = page.getByRole("combobox", { name: "Data", exact: true });
  const quant = async (name: string) => {
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.locator("summary", { hasText: "Quant" }).click();
    await nav.getByRole("link", { name, exact: true }).click();
    // Both pages have a "Data" list, so wait until the old page has gone.
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
  };

  await page.goto(`/quant/explore?run=${run}`);
  await expect(page.getByText(/identical to the saved one/)).toBeVisible();
  await quant("Forecast");
  // Both pages have a Data list, so choose only once the new page is there.
  await expect(page.getByTestId("forecast-dataset")).toBeVisible();
  await data.selectOption("brent_oil");
  await expect(page.getByTestId("forecast-dataset")).toContainText("Brent");
  await page.goBack();
  await expect(page.getByTestId("explore-dataset")).toHaveText("sample: lab measurements");
  await expect(page.getByText(/identical to the saved one/)).toBeVisible();

  // A run of one's own takes its place, and the sentence about the saved one goes.
  await page.getByLabel("Date column").selectOption("");
  await runAndWait(page, page.getByRole("button", { name: "Explore", exact: true }));
  await expect(page.getByText(/identical to the saved one/)).toHaveCount(0);
});

test("cleaning steps stay with their data when another file is read on Datasets", async ({
  page,
}) => {
  const data = page.getByRole("combobox", { name: "Data", exact: true });
  await page.goto("/quant/clean");
  await data.selectOption("messy_survey").catch(() => {});
  await page.getByLabel("New step").selectOption("drop_duplicates");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.locator('header.page-header a[href="/quant/datasets"]').first().click();
  await page.getByLabel("Sample dataset").selectOption("ar1_series");
  await page.getByRole("button", { name: "Profile dataset" }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("300");
  await page.getByLabel("Sample dataset").selectOption("messy_survey");
  await page.getByRole("button", { name: /^Profile/ }).click();
  await expect(page.getByTestId("profile-rows")).toHaveText("10");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Remove step 1" })).toBeVisible();
});
