import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { NeedsData } from "./NeedsData";

function Page({ onUse }: { onUse: () => void }) {
  const { dataset } = useQuantData();
  return dataset ? (
    <p>Using {dataset.label}</p>
  ) : (
    <NeedsData
      testId="needs"
      sample="unequal_spread"
      title="Line with unequal spread"
      onUse={onUse}
    >
      other data
    </NeedsData>
  );
}
const reply = (body: unknown, status = 200) =>
  vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
afterEach(() => vi.unstubAllGlobals());

it("loads the suggested sample without saving anything", async () => {
  const fetch = reply({ dataset: { sha256: "ab" }, columns: [{ name: "x" }, { name: "y" }] });
  vi.stubGlobal("fetch", fetch);
  const onUse = vi.fn();
  render(
    <QuantDataProvider>
      <Page onUse={onUse} />
    </QuantDataProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Use the sample" }));
  expect(await screen.findByText("Using sample: unequal spread")).toBeInTheDocument();
  expect(onUse).toHaveBeenCalledOnce();
  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(init.body as string)).toMatchObject({
    source: { kind: "sample", sample_id: "unequal_spread" },
    save_experiment: false,
  });
});

it("says when the sample could not be read", async () => {
  vi.stubGlobal("fetch", reply({ detail: "Broken" }, 500));
  render(
    <QuantDataProvider>
      <Page onUse={() => {}} />
    </QuantDataProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Use the sample" }));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Use the sample" })).toBeEnabled();
});
