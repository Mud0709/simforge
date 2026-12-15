import { AbortedError, ApiError, describeError, simulateOscillator } from "./client";

describe("describeError", () => {
  it("passes through string details", () => {
    expect(describeError("Use method='Radau'", 422)).toBe("Use method='Radau'");
  });

  it("formats FastAPI validation errors with field paths", () => {
    const detail = [
      { loc: ["body", "parameters", "mass"], msg: "Input should be greater than 0" },
      { loc: ["body", "parameters"], msg: "Value error, zero flight time" },
    ];
    expect(describeError(detail, 422)).toBe(
      "parameters.mass: Input should be greater than 0; parameters: zero flight time",
    );
  });

  it("falls back to the status code", () => {
    expect(describeError(undefined, 500)).toBe("Request failed with status 500");
  });
});

describe("request cancellation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects with AbortedError, not a connection error, when the page aborts", async () => {
    // A fetch that honours the signal the way browsers do: it rejects with an AbortError.
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError")),
          );
        }),
    );
    const controller = new AbortController();
    const pending = simulateOscillator({}, controller.signal);
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(AbortedError);
  });

  it("still reports an unreachable API as an ApiError when nothing was aborted", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    const err = await simulateOscillator({}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(0);
  });
});
