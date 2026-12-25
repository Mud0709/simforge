import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

const path = vi.hoisted(() => ({ now: "/physics/gas", browser: true }));
vi.mock("next/navigation", () => ({ usePathname: () => path.now }));
vi.mock("@/lib/runs/browserRuns", async (original) => ({
  ...(await original<object>()),
  get RUNS_IN_BROWSER() {
    return path.browser;
  },
}));

/** Fresh modules: they remember when the server last answered. */
async function load() {
  vi.resetModules();
  const [{ WakeServer }, { CancelRun }, { simulateSolow }] = await Promise.all([
    import("@/components/WakeServer"),
    import("@/components/CancelRun"),
    import("./client"),
  ]);
  return { WakeServer, CancelRun, simulateSolow };
}

const ok = () => Promise.resolve(new Response("{}", { status: 200 }));
const fetched = vi.fn<typeof fetch>(ok);

beforeEach(() => {
  vi.useFakeTimers();
  fetched.mockReset().mockImplementation(ok);
  vi.stubGlobal("fetch", fetched);
  Object.assign(path, { now: "/physics/gas", browser: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("waking the public server", () => {
  it("asks once when a model's page opens, and again only after a quiet spell", async () => {
    const { WakeServer } = await load();
    render(<WakeServer />);
    await pass(0);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0]?.[0]).toBe("/api/v1/health?page=%2Fphysics%2Fgas");
    await pass(60_000);
    fireEvent.input(document.body);
    expect(fetched).toHaveBeenCalledTimes(1);
    await pass(5 * 60_000);
    fireEvent.input(document.body);
    fireEvent.input(document.body);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("gets each page's own models ready, one at a time", async () => {
    let first: (r: Response) => void = () => {};
    fetched.mockImplementationOnce(() => new Promise((resolve) => (first = resolve)));
    const { WakeServer } = await load();
    const { rerender } = render(<WakeServer />);
    path.now = "/economy/solow";
    rerender(<WakeServer />);
    await pass(0);
    expect(fetched).toHaveBeenCalledTimes(1);
    first(await ok());
    await pass(0);
    expect(fetched.mock.calls[1]?.[0]).toBe("/api/v1/health?page=%2Feconomy%2Fsolow");
    path.now = "/physics/gas";
    rerender(<WakeServer />);
    await pass(0);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("skips the pages passed through during a start", async () => {
    let first: (r: Response) => void = () => {};
    fetched.mockImplementationOnce(() => new Promise((resolve) => (first = resolve)));
    const { WakeServer } = await load();
    const { rerender } = render(<WakeServer />);
    for (path.now of ["/economy/solow", "/quant/clean", "/physics/pendulum"])
      rerender(<WakeServer />);
    first(await ok());
    await pass(0);
    expect(fetched.mock.calls.slice(1).map(([url]) => url)).toEqual([
      "/api/v1/health?page=%2Fphysics%2Fpendulum",
    ]);
  });

  it.each([
    ["fails", () => Promise.resolve(new Response("", { status: 500 }))],
    ["never answers", () => new Promise<Response>(() => {})],
  ])("tries at most every half minute when the server %s", async (_what, answer) => {
    fetched.mockImplementation(answer);
    const { WakeServer } = await load();
    render(<WakeServer />);
    for (let i = 0; i < 100; i++) {
      fireEvent.input(document.body);
      await pass(100);
    }
    expect(fetched).toHaveBeenCalledTimes(1);
    await pass(60_000);
    fireEvent.input(document.body);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("starts before the page's code is there, and doesn't ask twice", async () => {
    window.history.replaceState({}, "", "/physics/gas");
    const { WAKE_SCRIPT } = await import("./waking");
    window.eval(WAKE_SCRIPT);
    expect(fetched).toHaveBeenCalledTimes(1);
    const { WakeServer, simulateSolow } = await load();
    render(<WakeServer />);
    await act(() => simulateSolow({}));
    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/health?page=%2Fphysics%2Fgas",
      "/api/v1/economy/solow/simulate",
    ]);
  });

  it("leaves the server alone on a page with nothing to run, and at home", async () => {
    path.now = "/about";
    render(
      <>
        {[(await load()).WakeServer].map((W) => (
          <W key="w" />
        ))}
      </>,
    );
    cleanup();
    Object.assign(path, { now: "/physics/gas", browser: false });
    const { WakeServer } = await load();
    render(<WakeServer />);
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("a run pressed while the server is starting", () => {
  /** The start never answers; a run does. */
  const slowStart = (url: unknown) =>
    String(url).includes("health") ? new Promise<Response>(() => {}) : ok();
  const runs = () => fetched.mock.calls.filter(([url]) => !String(url).includes("health")).length;

  it("waits for that start, so that it isn't given to a second sleeping server", async () => {
    let started: (r: Response) => void = () => {};
    fetched.mockImplementationOnce(() => new Promise((resolve) => (started = resolve)));
    const { WakeServer, simulateSolow } = await load();
    render(<WakeServer />);
    const run = simulateSolow({});
    await pass(3000);
    expect(runs()).toBe(0);
    started(await ok());
    await pass(0);
    expect(runs()).toBe(1);
    await run;
  });

  it("is sent anyway after six seconds, and can be cancelled before", async () => {
    fetched.mockImplementation(slowStart);
    const { WakeServer, simulateSolow } = await load();
    const { cancelRuns } = await import("./running");
    render(<WakeServer />);
    const cancelled = simulateSolow({}).catch((err: Error) => err.message);
    await pass(1000);
    act(cancelRuns);
    await pass(0);
    expect(await cancelled).toBe("Run cancelled.");
    expect(runs()).toBe(0);
    const run = simulateSolow({});
    await pass(5900);
    expect(runs()).toBe(0);
    await pass(200);
    expect(runs()).toBe(1);
    await run;
  });
});

describe("what a run shows while it works", () => {
  const never = () => new Promise<Response>(() => {});

  it("counts the seconds and says that the server was asleep", async () => {
    const { CancelRun, simulateSolow } = await load();
    fetched.mockImplementation(never);
    render(<CancelRun />);
    act(() => void simulateSolow({}));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await pass(1000);
    expect(screen.getByRole("status")).toHaveTextContent("Working it out.");
    await pass(4000);
    expect(screen.getByRole("status")).toHaveTextContent("The server was asleep");
    expect(screen.getByText("5 s")).toBeInTheDocument();
    await pass(26_000);
    expect(screen.getByRole("status")).toHaveTextContent("longer than it should");
  });

  it("doesn't blame a server that has just answered", async () => {
    const { CancelRun, simulateSolow } = await load();
    await simulateSolow({});
    fetched.mockImplementation(never);
    render(<CancelRun />);
    act(() => void simulateSolow({}));
    await pass(5000);
    expect(screen.getByRole("status")).toHaveTextContent("Still working");
  });
});
