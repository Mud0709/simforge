import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";

import { CancelRun } from "@/components/CancelRun";
import { simulateSolow } from "./client";
import { cancelRuns } from "./running";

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

  it("is sent again too when the answer is cut off part-way", async () => {
    const cut = new Response(
      new ReadableStream({ start: (c) => c.error(new TypeError("network error")) }),
    );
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

  it("is not sent again once it is cancelled", async () => {
    fetched.mockImplementation((_url, init) =>
      init?.signal?.aborted ? Promise.reject(new DOMException("aborted", "AbortError")) : drops(),
    );
    const result = run();
    await pass(100); // between the drop and the second try
    act(cancelRuns);
    await pass(5000);
    expect(await result).toBe("Run cancelled.");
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

  it("is one on a server with its own log, which may have saved it", async () => {
    site.browser = false;
    fetched.mockImplementation(drops);
    const result = run();
    await pass(5000);
    expect(await result).toMatch("Is the backend running");
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});
