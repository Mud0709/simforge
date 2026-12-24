/**
 * On a slow connection a page can be seen before its code has arrived. Two things went wrong then:
 * a setting typed early showed on the page but the run used the old one, and pressing Run made the
 * browser reload the page. This small script comes with the page's text. It notes both, and
 * `replayEarly` carries them out once the code is there to handle them. It notes what was chosen
 * too, because the starting code may already have put the box back to its default by then.
 */
export const EARLY_SCRIPT = `window.simforgeEarly = { edited: new Map(), form: null };
["input", "change"].forEach((kind) => addEventListener(kind, (e) => {
  const early = window.simforgeEarly;
  const { type, value, checked } = e.target;
  if (early) early.edited.set(e.target, /^(checkbox|radio)$/.test(type) ? checked : value);
}, true));
addEventListener("submit", (e) => {
  if (!window.simforgeEarly) return;
  e.preventDefault();
  window.simforgeEarly.form = e.target;
}, true);`;

type EarlyWindow = Window & {
  simforgeEarly?: { edited: Map<Element, unknown>; form: HTMLFormElement | null } | null;
};

/** Set a box as a person would. React overlooks a value that it has not seen change. */
function retype(box: HTMLInputElement | HTMLTextAreaElement, typed: string) {
  box.value = box.defaultValue;
  const own = Object.getPrototypeOf(box) as object;
  Object.getOwnPropertyDescriptor(own, "value")!.set!.call(box, typed);
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

function replay(el: Element, chosen: unknown) {
  if (el instanceof HTMLSelectElement) {
    el.value = String(chosen);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (el instanceof HTMLInputElement && /^(checkbox|radio)$/.test(el.type)) {
    if (chosen !== el.defaultChecked) {
      el.checked = el.defaultChecked;
      el.click();
    }
  } else if (
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && el.type !== "file")
  ) {
    retype(el, String(chosen));
  }
}

export function replayEarly() {
  const w = window as EarlyWindow;
  const early = w.simforgeEarly;
  w.simforgeEarly = null; // from here on the page handles everything itself
  if (!early) return;
  // This is called while React is still busy with its first update. During that it puts a box back
  // to its old value before the page has read the new one, so wait until it has finished.
  setTimeout(() => {
    for (const [el, chosen] of early.edited) if (el.isConnected) replay(el, chosen);
    const { form } = early;
    // Once the page has taken in the settings.
    if (form) setTimeout(() => form.isConnected && form.requestSubmit(), 0);
  }, 0);
}
