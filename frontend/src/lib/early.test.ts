import { afterEach, expect, it, vi } from "vitest";

import { replayEarly } from "./early";

type EarlyWindow = Window & { simforgeEarly?: unknown };

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as EarlyWindow).simforgeEarly;
});

it("does nothing when nothing was pressed or typed early", () => {
  expect(() => replayEarly()).not.toThrow();
});

it("submits once the settings have been taken in, and only while the form is there", async () => {
  document.body.innerHTML = `<form><input id="a" value="1"></form>`;
  const form = document.querySelector("form")!;
  const box = document.querySelector("input")!;
  box.value = "2";
  const order: string[] = [];
  box.addEventListener("input", () => order.push(`typed ${box.value}`));
  form.requestSubmit = vi.fn(() => order.push("submitted"));
  (window as EarlyWindow).simforgeEarly = { edited: [box], form };
  replayEarly();
  await new Promise((done) => setTimeout(done, 5));
  expect(order).toEqual(["typed 2", "submitted"]);

  (window as EarlyWindow).simforgeEarly = { edited: [box], form };
  form.remove();
  replayEarly();
  await new Promise((done) => setTimeout(done, 5));
  expect(form.requestSubmit).toHaveBeenCalledTimes(1);
});
