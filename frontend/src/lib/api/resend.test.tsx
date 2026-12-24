import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";

import { CancelRun } from "@/components/CancelRun";
import { simulateSolow } from "./client";
import { startingSample } from "@/lib/starting/starting";
import { cancelRuns } from "./running";

vi.unmock("@/lib/starting/starting");
const site = vi.hoisted(() => ({ browser: true }));
vi.mock("@/lib/runs/browserRuns", async (original) => ({
  ...(await original<object>()),
  get RUNS_IN_BROWSER() {
    return site.browser;
  },
}));

const fetched = vi.fn<typeof fetch>();
const drops = () => Promise.reject(new TypeError("Failed to fetch"));
const answers = (body = '{"answer":1}', status = 200) =>
  Promise.resolve(new Response(body, { status }));

beforeEach(() => {
  vi.useFakeTimers();
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
  site.browser = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** The run's answer, or the message it ended with. */
const run = () => simulateSolow({}).catch((err: Error) => err.message);

describe("a run whose connection drops", () => {
  it("is sent once more, the same, and the page says so", async () => {
    let answer: (r: Response) => void = () => {};
    fetched
      .mockImplementationOnce(drops)
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    render(<CancelRun />);
    const result = run();
    await pass(1000);
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(fetched.mock.calls[1]?.[1]?.body).toBe(fetched.mock.calls[0]?.[1]?.body);
    expect(screen.getByRole("status")).toHaveTextContent("your run was sent again");
    answer(await answers());
    await pass(0);
    expect(await result).toEqual({ answer: 1 });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each([
    ["Chrome and Safari", new TypeError("network error")],
    ["Firefox", new DOMException("The operation was aborted.", "AbortError")],
  ])("is sent again too when the answer is cut off part-way (%s)", async (_browser, error) => {
    const cut = new Response(new ReadableStream({ start: (c) => c.error(error) }));
    fetched.mockResolvedValueOnce(cut).mockImplementationOnce(() => answers());
    const result = run();
    await pass(1000);
    expect(await result).toEqual({ answer: 1 });
  });

  it("gives up after the second drop", async () => {
    fetched.mockImplementation(drops);
    const result = run();
    await pass(5000);
    expect(await result).toMatch("Could not reach SimForge");
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("gives the usual advice if the second try is slow", async () => {
    fetched.mockImplementationOnce(drops).mockImplementationOnce(() => new Promise(() => {}));
    render(<CancelRun />);
    void run();
    await pass(31_000);
    expect(screen.getByRole("status")).toHaveTextContent("taking longer than it should");
    act(cancelRuns);
  });
});

describe("cancelling", () => {
  /** A request that never answers, but ends when it is cancelled, as a browser's does. */
  const hangs: typeof fetch = (_url, init) =>
    new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
    });

  it.each([
    ["the first try", [hangs], 100, 1],
    ["the wait before the second", [drops], 100, 1],
    ["the second try", [drops, hangs], 1000, 2],
  ])("during %s ends the run at once", async (_when, tries, after, sent) => {
    tries.forEach((t) => fetched.mockImplementationOnce(t));
    const result = run();
    await pass(after);
    expect(fetched).toHaveBeenCalledTimes(sent);
    act(cancelRuns);
    await pass(0);
    expect(await Promise.race([result, Promise.resolve("still going")])).toBe("Run cancelled.");
    await pass(5000);
    expect(fetched).toHaveBeenCalledTimes(sent);
  });
});

describe("a run that is not sent again", () => {
  it.each([422, 500, 504])("is one the server answered with %i", async (status) => {
    fetched.mockImplementation(() => answers('{"detail":"No."}', status));
    const result = run();
    await pass(5000);
    expect(await result).toBeTypeOf("string");
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("is one whose whole answer is not JSON", async () => {
    fetched.mockImplementation(() => answers("<html></html>"));
    void run();
    await pass(5000);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("is one on a server with its own log, which may have saved it", async () => {
    site.browser = false;
    fetched.mockImplementation(drops);
    const result = run();
    await pass(5000);
    expect(await result).toMatch("Is the backend running");
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe("the result a page opens on", () => {
  it.each([
    ["never came", drops],
    ["was cut off", () => answers('{"tips":{"sha')],
  ])("is asked for once more when the file %s", async (_what, fails) => {
    fetched
      .mockImplementationOnce(fails)
      .mockImplementationOnce(() => answers('{"tips":{"sha256":"a","columns":[]}}'));
    expect(await startingSample("tips" as never)).toEqual({ sha256: "a", columns: [] });
  });
});
