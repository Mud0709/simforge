import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";

import { CancelRun } from "@/components/CancelRun";
import { ApiError, listExperiments, simulateSolow } from "./client";
import { cancelRunsElsewhere } from "./running";

/** A server that never answers: a request ends only when the browser gives it up. */
function neverAnswers() {
  const signals: (AbortSignal | undefined)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string, init?: RequestInit) => {
      signals.push(init?.signal ?? undefined);
      return new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      );
    }),
  );
  return signals;
}

function Page() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    await simulateSolow({}).catch((e: ApiError) => setMessage(e.message));
    setBusy(false);
  }
  return (
    <>
      <button onClick={() => void run()} disabled={busy}>
        Run
      </button>
      <CancelRun />
      <p>{message}</p>
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("cancelling a run", () => {
  it("offers Cancel only once a run takes a while, says so, and gives the focus back", async () => {
    const signals = neverAnswers();
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Run" }));
    expect(screen.queryByRole("button", { name: "Cancel run" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Cancel run" }));
    expect(signals[0]?.aborted).toBe(true);
    expect(await screen.findByText("Run cancelled.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel run" })).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "Run" })).toHaveFocus());
  });

  it("stops the runs of a page that was left, and only those", async () => {
    const signals = neverAnswers();
    window.history.pushState({}, "", "/physics/gas");
    const left = simulateSolow({}).catch((e: ApiError) => e.message);
    window.history.pushState({}, "", "/economy/solow");
    const here = simulateSolow({}).catch((e: ApiError) => e.message);
    act(() => cancelRunsElsewhere("/economy/solow"));
    expect(await left).toBe("Run cancelled.");
    expect(signals.map((s) => s?.aborted)).toEqual([true, false]);
    act(() => cancelRunsElsewhere("/")); // tidy up
    await here;
  });

  it("leaves reading the saved runs alone: only computing can be cancelled", () => {
    const signals = neverAnswers();
    void listExperiments();
    expect(signals).toEqual([undefined]);
  });
});
