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
    expect(fetched.mock.calls[0]?.[0]).toBe("/api/v1/health");
    await pass(60_000);
    fireEvent.input(document.body);
    expect(fetched).toHaveBeenCalledTimes(1);
    await pass(5 * 60_000);
    fireEvent.input(document.body);
    fireEvent.input(document.body);
    expect(fetched).toHaveBeenCalledTimes(2);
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
