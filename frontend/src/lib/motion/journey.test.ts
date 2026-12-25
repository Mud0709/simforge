import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

import { watchClicks } from "./journey";

/** A browser that takes its picture of the old page after `pictureMs`, or when told to skip it. */
let pictureMs = 0;
const skipped = vi.fn();
const browser = (given?: ViewTransitionUpdateCallback | StartViewTransitionOptions | null) => {
  const update = typeof given === "function" ? given : given?.update;
  let drawn = false;
  let end = () => {};
  const finished = new Promise<void>((resolve) => (end = resolve));
  const draw = () => {
    if (!drawn) {
      drawn = true;
      void update?.();
      end();
    }
  };
  setTimeout(draw, pictureMs);
  return {
    finished,
    skipTransition: () => {
      skipped();
      draw();
    },
  } as unknown as ViewTransition;
};

beforeAll(() => {
  vi.useFakeTimers();
  document.startViewTransition = browser;
  watchClicks();
});
beforeEach(() => skipped.mockClear());
afterAll(() => {
  vi.useRealTimers();
  delete (document as Partial<Document>).startViewTransition;
});

it("shows the new page without its animation when the browser takes no picture of the old one", () => {
  pictureMs = 4000; // Chromium's own limit
  const update = vi.fn();
  document.startViewTransition({ update });
  vi.advanceTimersByTime(700);
  expect(update).not.toHaveBeenCalled();
  vi.advanceTimersByTime(200);
  expect(skipped).toHaveBeenCalledOnce();
  expect(update).toHaveBeenCalledOnce();
});

it("leaves a move that starts in time alone", () => {
  pictureMs = 32; // two frames
  const update = vi.fn();
  document.startViewTransition(update);
  vi.advanceTimersByTime(5000);
  expect(update).toHaveBeenCalledOnce();
  expect(skipped).not.toHaveBeenCalled();
});
