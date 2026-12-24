/**
 * The animation player (docs/plans/ROADMAP_2_6_PLAN.md, Slice 2; D6-D8, D10). Only the two
 * boundaries are replaced: a hand-driven clock (wall time and frame requests) and `matchMedia`.
 * The scene is a stub that prints the master sample it is handed, so every expectation below is
 * a sample index worked out by hand from the grids (sample-and-hold: the largest i with
 * t[i] <= tau), never read back from the component.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LabProvider } from "../playback";
import { AnimationPlayer, type Clock } from "./AnimationPlayer";

/** A clock the test advances by hand; `advance(dt)` runs the frame callbacks queued so far once. */
function fakeClock() {
  let now = 100; // wall seconds; an arbitrary non-zero origin
  let next = 1;
  let pending = new Map<number, () => void>();
  const clock: Clock = {
    now: () => now,
    requestFrame: (cb) => {
      pending.set(next, cb);
      return next++;
    },
    cancelFrame: (id) => void pending.delete(id),
  };
  return {
    clock,
    pendingCount: () => pending.size,
    advance(dt: number) {
      now += dt;
      const run = pending;
      pending = new Map();
      act(() => run.forEach((cb) => cb()));
    },
  };
}

/** A `matchMedia` whose reduced-motion answer the test can flip, firing the change event. */
function fakeMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const matchMedia = ((query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
  })) as unknown as typeof window.matchMedia;
  return {
    matchMedia,
    set(value: boolean) {
      matches = value;
      act(() => listeners.forEach((l) => l({ matches })));
    },
  };
}

const T11 = Array.from({ length: 11 }, (_, i) => i); // t = 0..10 s; default rate 1x (10 s)

function setup(props: Partial<Parameters<typeof AnimationPlayer>[0]> & { reduced?: boolean } = {}) {
  const c = fakeClock();
  const m = fakeMedia(props.reduced ?? false);
  const view = render(
    <AnimationPlayer
      tracks={props.tracks ?? [{ t: T11 }]}
      cycles={props.cycles}
      clock={c.clock}
      matchMedia={m.matchMedia}
    >
      {({ index }) => <span data-testid="scene">{index}</span>}
    </AnimationPlayer>,
  );
  return { c, m, view };
}

const shown = () => Number(screen.getByTestId("scene").textContent);
const slider = () => screen.getByRole("slider");
const readout = () => screen.getByTestId("readout");

describe("AnimationPlayer", () => {
  it("never plays before the user presses Play (no autoplay, no frame requested)", () => {
    const { c } = setup();
    expect(c.pendingCount()).toBe(0);
    c.advance(10);
    expect(shown()).toBe(0);
    expect(screen.getByRole("button", { name: "Play" })).toBeEnabled();
  });

  it("Play advances the shown sample with the clock and stops at the last sample", async () => {
    const user = userEvent.setup();
    const { c } = setup();
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    c.advance(2.5); // tau = 0 + 1 * 2.5 -> the largest i with i <= 2.5 is 2
    expect(shown()).toBe(2);
    c.advance(4); // tau = 6.5 -> 6
    expect(shown()).toBe(6);
    c.advance(100); // past t_end = 10: clamps to the last sample (index 10) and stops
    expect(shown()).toBe(10);
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(c.pendingCount()).toBe(0); // the loop has ended; nothing left scheduled
  });

  it("holds the words for a quarter of a second while the picture moves, then stops on the sample shown", async () => {
    const user = userEvent.setup();
    const c = fakeClock();
    const t = Array.from({ length: 101 }, (_, i) => i / 20); // 20 samples a second, 5 s at 1x
    render(
      <AnimationPlayer tracks={[{ t }]} clock={c.clock} matchMedia={fakeMedia(false).matchMedia}>
        {({ index, places, read }) => (
          <span data-testid="scene">
            {`${index} ${places[0]!.sample} ${read.index} ${read.places[0]!.sample} ${read.tau}`}
          </span>
        )}
      </AnimationPlayer>,
    );
    const at = () => screen.getByTestId("scene").textContent;
    await user.click(screen.getByRole("button", { name: "Play" }));
    c.advance(0.11);
    expect(at()).toBe("2 2 2 2 0.1");
    c.advance(0.1); // 0.21 s in, 0.1 s after the words changed: only the picture moves
    expect(at()).toBe("4 4 2 2 0.1");
    c.advance(0.16); // 0.37 s in, 0.26 s after: both move
    expect(at()).toBe("7 7 7 7 0.35");
    c.advance(0.1);
    expect(at()).toBe("9 9 7 7 0.35");
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(at()).toBe("9 9 9 9 0.45");
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(at()).toBe("10 10 10 10 0.5");
  });

  it("Play at the end restarts from sample 0", async () => {
    const user = userEvent.setup();
    const { c } = setup();
    await user.click(screen.getByRole("button", { name: "Play" }));
    c.advance(100);
    expect(shown()).toBe(10);
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(shown()).toBe(0);
    c.advance(3.5);
    expect(shown()).toBe(3);
  });

  it("Pause freezes the sample and cancels the next frame", async () => {
    const user = userEvent.setup();
    const { c } = setup();
    await user.click(screen.getByRole("button", { name: "Play" }));
    c.advance(4.5);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(c.pendingCount()).toBe(0);
    c.advance(50);
    expect(shown()).toBe(4);
  });

  it("slider keys select sample i +/- 1, 0 and N - 1; readout and aria-valuetext name its time", async () => {
    const user = userEvent.setup();
    setup({ tracks: [{ t: [0, 0.1, 0.3, 1] }] });
    expect(slider()).toHaveAttribute("aria-valuetext", "t = 0 s, sample 1 of 4");
    slider().focus();
    await user.keyboard("{ArrowRight}");
    expect(shown()).toBe(1);
    expect(slider()).toHaveAttribute("aria-valuetext", "t = 0.1 s, sample 2 of 4");
    expect(readout()).toHaveTextContent("t = 0.1 s, sample 2 of 4");
    await user.keyboard("{ArrowRight}");
    expect(shown()).toBe(2);
    expect(slider()).toHaveAttribute("aria-valuetext", "t = 0.3 s, sample 3 of 4");
    await user.keyboard("{ArrowLeft}");
    expect(shown()).toBe(1);
    await user.keyboard("{End}");
    expect(shown()).toBe(3);
    expect(readout()).toHaveTextContent("t = 1 s, sample 4 of 4");
    await user.keyboard("{ArrowRight}"); // clamped: no sample beyond the last
    expect(shown()).toBe(3);
    await user.keyboard("{Home}");
    expect(shown()).toBe(0);
    await user.keyboard("{ArrowLeft}"); // clamped at the first
    expect(shown()).toBe(0);
  });

  it("PageUp and PageDown move by 10% of the samples", async () => {
    const user = userEvent.setup();
    setup({ tracks: [{ t: Array.from({ length: 101 }, (_, i) => i / 10) }] }); // 101 samples
    slider().focus();
    await user.keyboard("{PageUp}"); // 10% of 100 intervals = 10 samples
    expect(shown()).toBe(10);
    await user.keyboard("{PageDown}{PageDown}");
    expect(shown()).toBe(0);
  });

  it("a scrub (change event) selects that sample", () => {
    setup();
    fireEvent.change(slider(), { target: { value: "7" } });
    expect(shown()).toBe(7);
  });

  it("Step buttons move one sample", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    expect(shown()).toBe(2);
    await user.click(screen.getByRole("button", { name: "Step back" }));
    expect(shown()).toBe(1);
  });

  describe("reduced motion (D8)", () => {
    it("disables Play with a visible note; Step forward and the slider still move", async () => {
      const user = userEvent.setup();
      const { c } = setup({ reduced: true });
      expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
      expect(screen.getByText(/reduced motion/i)).toBeVisible();
      await user.click(screen.getByRole("button", { name: "Step forward" }));
      expect(shown()).toBe(1);
      fireEvent.change(slider(), { target: { value: "5" } });
      expect(shown()).toBe(5);
      expect(c.pendingCount()).toBe(0);
    });

    it("a preference that turns on mid-play pauses it and disables Play", async () => {
      const user = userEvent.setup();
      const { c, m } = setup();
      expect(screen.queryByText(/reduced motion/i)).toBeNull();
      await user.click(screen.getByRole("button", { name: "Play" }));
      c.advance(2.5);
      m.set(true);
      expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
      expect(c.pendingCount()).toBe(0);
      c.advance(10);
      expect(shown()).toBe(2);
    });
  });

  describe("rate (D5, D6, D9)", () => {
    it("changing the rate mid-play keeps tau continuous (re-anchors)", async () => {
      const user = userEvent.setup();
      const { c } = setup();
      await user.click(screen.getByRole("button", { name: "Play" }));
      c.advance(3.5); // tau = 3.5 -> sample 3
      await user.selectOptions(screen.getByLabelText("Playback rate"), "2");
      c.advance(0); // still tau = 3.5: no jump (an un-re-anchored clock would give 2 * 3.5 = 7)
      expect(shown()).toBe(3);
      c.advance(1); // tau = 3.5 + 2 * 1 = 5.5 -> sample 5 (rate not applied would give 4.5 -> 4)
      expect(shown()).toBe(5);
    });

    it('labels "real time (approximate)" only at 1x', async () => {
      const user = userEvent.setup();
      setup();
      const label = () => screen.getByTestId("rate-label");
      expect(label()).toHaveTextContent("real time (approximate)");
      await user.selectOptions(screen.getByLabelText("Playback rate"), "5");
      expect(label()).not.toHaveTextContent("real time");
      expect(label()).toHaveTextContent("5×");
      await user.selectOptions(screen.getByLabelText("Playback rate"), "1");
      expect(label()).toHaveTextContent("real time (approximate)");
    });

    it("starts at the D5 default for the run: 100 s plays at 10x", () => {
      setup({ tracks: [{ t: [0, 50, 100] }] });
      expect(screen.getByLabelText("Playback rate")).toHaveValue("10");
    });

    it("warns when the oscillator is under-resolved at 100x and clears at 1x (D9 example)", async () => {
      const user = userEvent.setup();
      // 20 s, 400 samples, 20 cycles: T = 1 s; series term 399/20 = 19.95, frame term 60 / r.
      const t = Array.from({ length: 400 }, (_, i) => (i * 20) / 399);
      setup({ tracks: [{ t }], cycles: 20 });
      const warning = () => screen.queryByText(/under-resolved/i);
      expect(warning()).toBeNull(); // 1x: min(19.95, 60) = 19.95 >= 8
      await user.selectOptions(screen.getByLabelText("Playback rate"), "100");
      expect(warning()).toBeInTheDocument(); // min(19.95, 0.6) = 0.6 < 8, frame term binds
      expect(warning()).toHaveTextContent(/slower rate/i);
      await user.selectOptions(screen.getByLabelText("Playback rate"), "1");
      expect(warning()).toBeNull();
    });

    it("names the series term when it binds, and never warns without `cycles` (projectile)", () => {
      // 100 cycles over 20 s in 400 samples: 399/100 = 3.99 < 8, series term binds at 1x.
      const t = Array.from({ length: 400 }, (_, i) => (i * 20) / 399);
      const { view } = setup({ tracks: [{ t }], cycles: 100 });
      expect(screen.getByText(/under-resolved/i)).toHaveTextContent(/shorter duration/i);
      view.unmount();
      setup({ tracks: [{ t }] });
      expect(screen.queryByText(/under-resolved/i)).toBeNull();
    });
  });

  describe("speed from one run to the next", () => {
    // As the pages do it: one workspace, and a new player for each run. The numbers are the
    // hand-worked cases of `startingRate` in timeline.test.ts.
    const page = (run: number, end: number) => (
      <LabProvider runButton={null}>
        <AnimationPlayer
          key={run}
          tracks={[{ t: [0, end / 2, end] }]}
          clock={fakeClock().clock}
          matchMedia={fakeMedia(false).matchMedia}
        >
          {() => null}
        </AnimationPlayer>
      </LabProvider>
    );
    const speed = () => screen.getByLabelText("Playback rate");
    const note = () => screen.queryByTestId("speed-note");

    it("keeps it, and says so when a run needs another one", () => {
      const view = render(page(1, 10));
      expect(speed()).toHaveValue("1");
      view.rerender(page(2, 1.5));
      expect(speed()).toHaveValue("1");
      expect(note()).toBeNull();
      view.rerender(page(3, 0.8));
      expect(speed()).toHaveValue("0.1");
      expect(note()).toHaveTextContent(/\(Real time\) .* 0\.8 s .* too short .* plays at 0\.1×/);
      // That speed was only for the short run: the next one is back in real time.
      view.rerender(page(4, 2.6));
      expect(speed()).toHaveValue("1");
      expect(note()).toBeNull();
    });

    it("keeps a speed that was picked, also for a run it plays in under a second", async () => {
      const user = userEvent.setup();
      const view = render(page(1, 0.8));
      expect(speed()).toHaveValue("0.1");
      await user.selectOptions(speed(), "1");
      view.rerender(page(2, 0.8));
      expect(speed()).toHaveValue("1");
      expect(note()).toBeNull();
      view.rerender(page(3, 0.9));
      expect(speed()).toHaveValue("1");
    });
  });

  describe("readout aria-live (D7)", () => {
    it('is "polite" while paused and "off" while playing', async () => {
      const user = userEvent.setup();
      const { c } = setup();
      expect(readout()).toHaveAttribute("aria-live", "polite");
      await user.click(screen.getByRole("button", { name: "Play" }));
      expect(readout()).toHaveAttribute("aria-live", "off");
      c.advance(100); // reaches the end and stops
      expect(readout()).toHaveAttribute("aria-live", "polite");
    });

    it('is "off" while the slider has focus, which announces its own aria-valuetext', async () => {
      const user = userEvent.setup();
      setup();
      await user.click(screen.getByRole("slider", { name: "Time" }));
      expect(readout()).toHaveAttribute("aria-live", "off");
      await user.click(screen.getByRole("button", { name: "Step forward" }));
      expect(readout()).toHaveAttribute("aria-live", "polite");
    });
  });

  it("places every track by its own grid; the longest is the master the slider runs over", () => {
    const c = fakeClock();
    const m = fakeMedia(false);
    render(
      <AnimationPlayer
        tracks={[{ t: [0, 1, 2] }, { t: [0, 0.5, 1, 1.5, 2, 2.5, 3] }]}
        clock={c.clock}
        matchMedia={m.matchMedia}
      >
        {({ places }) => (
          <span data-testid="scene">
            {places.map((p) => `${p.sample}${p.ended ? "e" : ""}`).join(",")}
          </span>
        )}
      </AnimationPlayer>,
    );
    expect(slider()).toHaveAttribute("max", "6"); // 7 samples on the master (second) track
    fireEvent.change(slider(), { target: { value: "6" } }); // tau = 3
    expect(screen.getByTestId("scene")).toHaveTextContent("2e,6"); // first track held, ended
  });
});
