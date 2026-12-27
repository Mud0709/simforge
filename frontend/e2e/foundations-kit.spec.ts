import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";

import { shownRunId } from "./helpers";

// Full stack for the later IB Foundations pages: browser -> Next.js -> FastAPI -> SQLite. Every
// expected number is worked by hand from the page's starting settings.

const run = async (page: Page) => {
  await page.getByRole("button", { name: "Run", exact: true }).click();
  return shownRunId(page);
};

const PAGES: [path: string, answer: RegExp, letters: number][] = [
  // Qd = 1000 - 50P meets Qs = -200 + 100P at 600; $3 of harm per unit moves the best to 500.
  ["economy/externalities", /^500 units is best.*makes 600.*\$150 of welfare is lost/, 2],
  // Output 830 + 50 on the flat part, where the price level is 80.
  ["economy/ad-as", /^More spending means more output.*\$830 billion.*\$880 billion/, 2],
  // 128 more pounds over slopes of 480 + 800: ten cents.
  ["economy/exchange-rate", /\$1\.25.*\$1\.35.*up 8%/, 2],
  // Areas between P = 8 and P = 5: buyers 2025, firms 1350.
  ["economy/trade", /^Buyers win from trade.*\$2025.*\$1350.*\$675/, 1],
  // 1.06/1.04/1.03 = 0.9895.
  ["economy/gdp", /^The country made less per person.*fell 1%/, 3],
  // 5 kg at 30 degrees: 24.5 N down the slope against 0.4 x 42.5 = 17 N.
  ["physics/slope", /^The block will slide down, 2\.36 m\/s.*24\.5 N.*17 N/, 1],
  // 2 kg from 5 m: 98.1 J.
  ["physics/energy", /^The energy goes two ways: of the 98\.1 J/, 2],
  // 286/(2 x 0.65) = 220 Hz.
  ["physics/standing-waves", /^This string can play 220 Hz.*440 Hz.*660 Hz/, 1],
  // 500 x 340/310 and 500 x 340/370.
  ["physics/doppler", /548 Hz.*459 Hz/, 2],
  // 188 s to melt it all, 398 s to boiling: (600 - 398)/1130 = 18%.
  ["physics/heating", /melts at 0 °C.*boils at 100 °C.*18%/, 3],
  ["physics/gas-laws", /^When you squeeze the gas to 1 litre.*from 100.*to 200 kPa/, 2],
  // 12 V over 1 + 3 + 4 ohms. The voltages are on the second graph.
  ["physics/circuits", /1\.5 A.*1 A.*0\.5 A/, 3],
  // Sxy/Sxx = 151/42 = 3.6 and 61 + 3.6 = 64.6.
  ["quant/correlation", /^x predicts y roughly.*r = 0\.809.*y = 64\.6/, 1],
  // 1/2 = 0.5 m: 0.75 m is 1.5 wavelengths.
  ["physics/waves", /^The wave moves on.*0\.5 m.*1\.5 wavelengths/, 1],
  // 633 nm x 2 m / 0.25 mm = 5.064 mm between bright fringes; dark halfway.
  ["physics/interference", /^The waves cancel.*first 2\.53 mm.*0\.987 wavelengths/, 2],
  // 0.5 x 9.81/50 = 9.81 cm, and half of 4.905 x 0.0981 = 0.241 J.
  ["physics/springs", /^The spring stores 0\.241 J.*4\.91 N.*9\.81 cm.*0\.481 J/, 1],
  // 2 x 0.001² x 9.81 x 6540/(9 x 1.4) = 1.02 cm/s.
  ["physics/fluid", /^It falls at 1\.02 cm\/s.*99%/, 1],
  // The distances are as the roots of the charges, 2 to 1: 4 of the 6 cm.
  ["physics/charges", /^The field is zero between.*4 cm from charge 1.*9\.99 µN/, 1],
  // 1.76e11 C/kg x 10,000 V/m x (3 ns)²/2 = 0.79 cm.
  ["physics/deflection", /^The electron gets through, bent 0\.791 cm.*14\.8°.*0\.5 mT/, 1],
  // 1.1e-6/(π x 0.0002²) = 8.75 ohms.
  ["physics/resistance", /^Its material, length and thickness set it.*8\.75 Ω.*0\.685 A/, 1],
  // 400 halved twice, plus 40.
  [
    "physics/background",
    /^The surroundings are.*140 a minute.*only 100.*5\.76 min instead of 5/,
    1,
  ],
  // One point off adds 20 + 30 to spending; half of it becomes output on the sloping part.
  [
    "economy/monetary-policy",
    /^This is expansionary policy: cutting the interest rate.*\$935 billion.*\$960 billion/,
    2,
  ],
  // 8000/(2000 x 1%) = 400 t is where a boat breaks even; half as many boats leave 700 t.
  ["economy/commons", /^Shared fish run low.*24 boats ?, with 400 t.*12 boats.*700 t.*\$72,000/, 2],
  // Two points under the natural rate add two points of inflation.
  ["economy/phillips", /^You can trade.*5% to 3%.*2% to 4%.*back at 5% with inflation of 4%/, 3],
  // 40 more spending; half of it becomes output on the sloping part.
  [
    "economy/fiscal-policy",
    /^The government spends \$40 billion more.*\$935 billion.*\$955 billion.*deficit of \$45 billion/,
    2,
  ],
  // 16/(2 x 0.16) = 50 units at 20 - 6 = 14; 80 would be best and (14 - 8) x 30/2 = 90.
  [
    "economy/market-power",
    /^The monopoly makes 50 units.*\$14.*only \$8.*\$200 a day.*80 units.*\$90 of welfare/,
    2,
  ],
  // z = 1.2816: 170 + 8 x 1.2816 = 180.25.
  [
    "quant/inverse-normal",
    /^90% of the values are below 180\b.*1\.28 standard deviations above/,
    1,
  ],
  // sin 40/1.5 = 0.4285, so 25.4 degrees; the speed is 3/1.5.
  [
    "physics/refraction",
    /^The light bends towards the normal, from 40° to 25\.4°.*to 2\s×\s10⁸\sm\/s/,
    1,
  ],
  // 238.2/0.61 W/m2 is sigma T^4 at 288 K; 238.2 alone at 255 K.
  [
    "physics/greenhouse",
    /^The ground warms until it settles at 288 K \(14\.9 °C\).*as much energy as it takes in.*255 K.*33\.5 K warmer/,
    1,
  ],
  // 13.6 (1/4 - 1/9) = 1.89 eV and 1240/1.89 = 656 nm.
  [
    "physics/energy-levels",
    /^The electron falls from level 3.*to level 2.*1\.89 eV.*656 nm: red light/,
    2,
  ],
  // d = 158 x 1.44/5 = 45.5 fm; tan(half the angle) = 45.5/40; closest d/2 + sqrt(d^2/4 + 400).
  ["physics/gold-foil", /^The alpha particle is turned back, by 97\.4°.*53 fm.*6\.98 fm/, 1],
  // 2.5 x 0.8 x 0.75 x 0.8 = 1.2; 1 - 1/1.6 = 37.5% keeps it steady.
  [
    "physics/fission",
    /^Of the neutrons from one fission, 1\.2 on average cause another.*grows.*879 here.*37\.5% would keep it steady/,
    1,
  ],
  // 1/0.1 = 10 parsecs of 3.26 light years.
  [
    "physics/stars",
    /^This is a main sequence star.*as large as the Sun.*32\.6 light years.*about 10 billion years/,
    1,
  ],
  // a = 9.81 sin 20 / 1.4 = 2.40; v = sqrt(2 x 2.40 x 4) = 4.38; a block: sqrt(2 x 9.81 sin 20 x 4) = 5.18.
  [
    "physics/rotation",
    /^The solid ball rolls down in 1\.83 s and arrives at 4\.38 m\/s.*5\.18 m\/s/,
    1,
  ],
  // 8/0.8 = 10 years; gamma = 1/0.6, so 6 years on board.
  [
    "physics/relativity",
    /^On Earth.s clocks the journey takes 10 years.*only 6 years.*4\.8 light years/,
    1,
  ],
  // 100 kPa x 10 L = 1000 J of work; 3/2 x 1000 J warms it.
  ["physics/thermodynamics", /^40% of the heat becomes work: 1000 J of 2500 J.*1500 J/, 1],
  // 0.5 x 3 x 0.4 = 0.6 V through 2 ohm; 0.5 x 0.3 x 0.4 = 0.06 N.
  ["physics/induction", /^The moving rod makes a voltage of 0\.6 V.*0\.3 A.*0\.06 N/, 1],
  // 1240/400 = 3.10 eV; 3.10 - 2.3 = 0.80 eV.
  ["physics/quantum", /^Like particles here.*3\.1 eV.*2\.3 eV.*0\.8 eV/, 1],
  // 9 ill among 98.1 positives in 1000.
  ["quant/probability", /^A positive test moves.*1% to 9\.17%/, 0],
  // 2 x 0.3 + 5 x 0.15 + 20 x 0.05 = 2.35.
  ["quant/expected-value", /^This game is not worth.*\$2\.35.*costs \$3.*lose \$0\.65/, 1],
  // (400 x 9 + 300 x 8 + 200 x 7 + 100 x 6)/1000 = 8.
  ["quant/sampling", /^A few students can speak.*the truth is 8 ?\./, 2],
  // (210 + 252 + 210)/1024 = 65.6%. The letter is on the second graph.
  ["quant/distributions", /^After 1,000 tries.*exact chance is 65\.6%/, 0],
];

for (const [path, answer, letters] of PAGES) {
  test(`/foundations/${path} answers its question and reopens`, async ({ page }) => {
    await page.goto(`/foundations/${path}`);
    const id = await run(page);
    const why = page.getByTestId("why");
    await expect(why.locator(".point-letter")).toHaveCount(letters);
    // The letters are read out as "(point A)", and an answer that has its own "before" says
    // it is about this run; without those the text is the answer itself.
    await expect
      .poll(async () =>
        (await why.innerText())
          .replace(/\s*\(point\s+[A-D]\s*\)\s*/g, " ")
          .replace(/^In this run:\s*/, ""),
      )
      .toMatch(answer);
    await expect(page.locator(".chart .main-svg").first()).toBeVisible();
    await page.goto(`/foundations/${path}?run=${id}`);
    await expect(page.getByText(/Loaded the inputs of run/)).toBeVisible();
  });
}

test("a choice brings its own setting, and the run follows it into the export", async ({
  page,
}) => {
  await page.goto("/foundations/economy/trade");
  await expect(page.getByLabel(/^Tariff per unit/)).toHaveCount(0);
  await expect(async () => {
    await page.getByLabel("Protection").selectOption("tariff");
    await expect(page.getByLabel(/^Tariff per unit/)).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByLabel(/^Tariff per unit/).fill("1.25");
  const id = await run(page);
  // Price 6.25: bought 687.5, made 425, so 262.5 x 1.25 = 328.125 of revenue.
  const table = page.getByRole("table", { name: "Three situations" });
  await expect(table.getByRole("row", { name: /^Government/ })).toContainText("328.1");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /every result/ }).click(),
  ]);
  expect(await readFile(await download.path(), "utf8")).toContain("after.government,328.125");
  await page.goto(`/foundations/economy/trade?run=${id}`);
  await expect(page.getByLabel(/^Tariff per unit/)).toHaveValue("1.25");
});

test("settings the model can't handle are explained, not run", async ({ page }) => {
  await page.goto("/foundations/economy/trade");
  await page.getByLabel(/^World price/).fill("25");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".api-error, .field-error").first()).toBeVisible();
});

test("the picture plays when a run starts, and the clock moves with it", async ({ page }) => {
  await page.goto("/foundations/physics/energy");
  await run(page);
  const ball = page.getByTestId("ball");
  await expect(ball).toBeVisible();
  const x = async () => Number(await ball.getAttribute("cx"));
  const start = await x();
  await expect.poll(x).toBeGreaterThan(start + 20);
  // A motor has no track: its own fields and its own picture.
  await page.getByLabel("Situation").selectOption("motor");
  await expect(page.getByLabel(/^Resistive force/)).toHaveCount(0);
  await run(page);
  await expect(page.getByTestId("load")).toBeVisible();
  await expect(page.getByTestId("why")).toContainText("49%");
});

test("a setting the model refuses is explained beside Run", async ({ page }) => {
  await page.goto("/foundations/physics/doppler");
  await page.getByLabel(/^Speed \(/).fill("340");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".run-bar .api-error")).toContainText("below that of sound");
});
