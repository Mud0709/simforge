import { afterEach, expect, it, vi } from "vitest";

import { EARLY_SCRIPT, replayEarly } from "./early";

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
  (window as EarlyWindow).simforgeEarly = { edited: new Map([[box, "2"]]), form };
  replayEarly();
  await new Promise((done) => setTimeout(done, 5));
  expect(order).toEqual(["typed 2", "submitted"]);

  (window as EarlyWindow).simforgeEarly = { edited: new Map([[box, "2"]]), form };
  form.remove();
  replayEarly();
  await new Promise((done) => setTimeout(done, 5));
  expect(form.requestSubmit).toHaveBeenCalledTimes(1);
});

it("keeps what was chosen when the box was put back to its default meanwhile", async () => {
  document.body.innerHTML = `<select><option>tax</option><option>ceiling</option></select>
    <input id="n" value="1"><input id="c" type="checkbox">`;
  const [select, n, c] = document.body.querySelectorAll<HTMLInputElement>("select, input");
  const seen: unknown[] = [];
  select!.addEventListener("change", () => seen.push(select!.value));
  n!.addEventListener("input", () => seen.push(n!.value));
  c!.addEventListener("click", () => seen.push(c!.checked));
  new Function(EARLY_SCRIPT)();
  select!.value = "ceiling";
  select!.dispatchEvent(new Event("change", { bubbles: true }));
  n!.value = "7";
  n!.dispatchEvent(new Event("input", { bubbles: true }));
  c!.click();
  seen.length = 0;
  select!.value = "tax";
  n!.value = "1";
  c!.checked = false;
  replayEarly();
  expect(seen).toEqual([]); // not during React's own update
  await new Promise((done) => setTimeout(done, 5));
  expect(seen).toEqual(["ceiling", "7", true]);
});
