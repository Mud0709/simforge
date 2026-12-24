import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type ChosenDataset, QuantDataProvider, useQuantData } from "@/lib/quant/dataset";
import { MAX_FILE_BYTES } from "@/lib/quant/upload";
import { DatasetPicker } from "./DatasetPicker";

const START: ChosenDataset = {
  label: "sample: momentum prices",
  sha256: "m",
  source: { kind: "sample", sample_id: "momentum_prices" },
  options: {},
  columns: ["date", "price"],
};

const profile = (sha256: string) =>
  new Response(
    JSON.stringify({
      dataset: { sha256 },
      columns: [
        { name: "day", type: "date", numeric: null },
        { name: "level", type: "numeric", numeric: { min: 2 } },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

function Page({ onPick }: { onPick: (d: ChosenDataset) => string }) {
  const { dataset, setDataset, recipe, setRecipe } = useQuantData();
  const [resultKey, setResultKey] = useState('["m"]');
  useEffect(() => {
    setDataset(START);
    setRecipe([{ op: "drop_columns", columns: ["date"] }]);
    // Once, as a page someone has already been working on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <DatasetPicker testId="used" doing="Testing on" resultKey={resultKey} onPick={onPick} />
      <button onClick={() => setResultKey(JSON.stringify([dataset?.sha256, "other settings"]))}>
        run
      </button>
      <output data-testid="state">{JSON.stringify([dataset?.sha256, recipe.length])}</output>
    </>
  );
}
const open = () => {
  const onPick = vi.fn((d: ChosenDataset) => `Filled in ${d.columns.join()}.`);
  render(
    <QuantDataProvider>
      <Page onPick={onPick} />
    </QuantDataProvider>,
  );
  return onPick;
};
const state = () => JSON.parse(screen.getByTestId("state").textContent!) as [string, number];

afterEach(() => vi.unstubAllGlobals());

describe("DatasetPicker", () => {
  it("changes to a sample, says what was filled in and whose result is still shown", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => profile("b"));
    vi.stubGlobal("fetch", fetchMock);
    const onPick = open();
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");

    expect(await screen.findByTestId("used")).toHaveTextContent("real data: Brent oil price");
    expect(screen.getByTestId("dataset-picked")).toHaveTextContent(
      "Filled in day,level. The cleaning steps belong to the previous data, so they are off. " +
        "The result shown is still from sample: momentum prices.",
    );
    expect(onPick.mock.calls[0]![0]).toMatchObject({
      numbers: [{ name: "level", min: 2 }],
      dates: ["day"],
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).save_experiment).toBe(false);
    expect(state()).toEqual(["b", 0]);
  });

  it("names the data of the result on screen, not of the choice before", async () => {
    const user = userEvent.setup();
    const replies = ["b", "w", "b"];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => profile(replies.shift()!)),
    );
    open();
    const note = () => screen.getByTestId("dataset-picked");
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await waitFor(() => expect(state()[0]).toBe("b"));
    await user.selectOptions(screen.getByLabelText("Data"), "random_walk_prices");
    await waitFor(() => expect(state()[0]).toBe("w"));
    expect(note()).toHaveTextContent("still from sample: momentum prices.");
    // Run on this data: whatever setting changes next, the result is no longer other data's.
    await user.click(screen.getByRole("button", { name: "run" }));
    expect(note()).not.toHaveTextContent("still from");
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await waitFor(() => expect(note()).toHaveTextContent("still from sample: random walk prices."));
  });

  it("gives a dataset its cleaning steps back", async () => {
    const user = userEvent.setup();
    const replies = ["b", "m"];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => profile(replies.shift()!)),
    );
    open();
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await waitFor(() => expect(state()).toEqual(["b", 0]));
    await user.selectOptions(screen.getByLabelText("Data"), "momentum_prices");
    await waitFor(() => expect(state()).toEqual(["m", 1]));
    expect(screen.getByTestId("dataset-picked")).toHaveTextContent("cleaning steps are back on");
  });

  it("reads a file of one's own, with the separator it uses, and offers it again", async () => {
    const user = userEvent.setup();
    const replies = ["own", "b"];
    const fetchMock = vi.fn(async () => profile(replies.shift()!));
    vi.stubGlobal("fetch", fetchMock);
    open();
    await user.upload(
      screen.getByLabelText("Use my own CSV file"),
      new File(["day;level\n2024-01-01;2\n"], "mine.csv", { type: "text/csv" }),
    );
    await waitFor(() => expect(screen.getByTestId("used")).toHaveTextContent("mine.csv"));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      source: { kind: "upload" },
      options: { delimiter: "semicolon" },
    });

    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await waitFor(() => expect(state()[0]).toBe("b"));
    await user.selectOptions(screen.getByLabelText("Data"), "mine.csv");
    await waitFor(() => expect(state()[0]).toBe("own"));
    expect(fetchMock).toHaveBeenCalledTimes(2); // the file was not sent again
  });

  it("keeps the data it had when the new one can't be read", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => profile("x")),
    );
    const onPick = open();
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "big.csv");
    fireEvent.change(screen.getByLabelText("Use my own CSV file"), { target: { files: [big] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("the limit is 2 MiB");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await waitFor(() => expect(screen.getByRole("alert")).not.toHaveTextContent("2 MiB"));
    expect(state()).toEqual(["m", 1]);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("uses the last choice when two are made quickly, whichever answer comes first", async () => {
    const user = userEvent.setup();
    const pending: ((r: Response) => void)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve))),
    );
    open();
    await user.selectOptions(screen.getByLabelText("Data"), "brent_oil");
    await user.selectOptions(screen.getByLabelText("Data"), "ar1_series");
    pending[1]!(profile("second"));
    await waitFor(() => expect(state()[0]).toBe("second"));
    pending[0]!(profile("first"));
    await new Promise((r) => setTimeout(r, 20));
    expect(state()[0]).toBe("second");
  });

  it("fills a page in on arrival, when the data was chosen on another page", async () => {
    const onPick = vi.fn(() => "Price column: level.");
    function Elsewhere() {
      const { dataset, setDataset } = useQuantData();
      const chosen = { ...START, numbers: [{ name: "level", min: 2 }], dates: [] };
      return dataset ? (
        <DatasetPicker testId="used" doing="Testing on" resultKey={null} onPick={onPick} />
      ) : (
        <button onClick={() => setDataset(chosen)}>choose</button>
      );
    }
    render(
      <QuantDataProvider>
        <Elsewhere />
      </QuantDataProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "choose" }));
    await waitFor(() =>
      expect(screen.getByTestId("dataset-picked")).toHaveTextContent("Price column: level."),
    );
    expect(onPick).toHaveBeenCalledOnce();
  });
});
