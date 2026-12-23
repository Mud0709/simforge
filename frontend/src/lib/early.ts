/**
 * On a slow connection a page can be seen before its code has arrived. Two things went wrong then:
 * a setting typed early showed on the page but the run used the old one, and pressing Run made the
 * browser reload the page. This small script comes with the page's text. It notes both, and
 * `replayEarly` carries them out once the code is there to handle them.
 */
export const EARLY_SCRIPT = `window.simforgeEarly = { edited: [], form: null };
["input", "change"].forEach((kind) => addEventListener(kind, (e) => {
  const early = window.simforgeEarly;
  if (early && !early.edited.includes(e.target)) early.edited.push(e.target);
}, true));
addEventListener("submit", (e) => {
  if (!window.simforgeEarly) return;
  e.preventDefault();
  window.simforgeEarly.form = e.target;
}, true);`;

type EarlyWindow = Window & {
  simforgeEarly?: { edited: Element[]; form: HTMLFormElement | null } | null;
};

/** Set a box as a person would. React overlooks a value that it has not seen change. */
function retype(box: HTMLInputElement | HTMLTextAreaElement) {
  const typed = box.value;
  box.value = box.defaultValue;
  const own = Object.getPrototypeOf(box) as object;
  Object.getOwnPropertyDescriptor(own, "value")!.set!.call(box, typed);
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

export function replayEarly() {
  const w = window as EarlyWindow;
  const early = w.simforgeEarly;
  w.simforgeEarly = null; // from here on the page handles everything itself
  if (!early) return;
  for (const el of early.edited) {
    if (!el.isConnected) continue;
    if (el instanceof HTMLSelectElement) {
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (el instanceof HTMLInputElement && /^(checkbox|radio)$/.test(el.type)) {
      if (el.checked !== el.defaultChecked) {
        el.checked = el.defaultChecked;
        el.click();
      }
    } else if (
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLInputElement && el.type !== "file")
    ) {
      retype(el);
    }
  }
  const { form } = early;
  // Once the page has taken in the settings.
  if (form) setTimeout(() => form.isConnected && form.requestSubmit(), 0);
}
