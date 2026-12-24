import { useEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { EARLY_SCRIPT, replayEarly } from "./early";

/** Reads the choice inside the updater, as several labs do: React may run that later. */
function Lab() {
  const [form, setForm] = useState({ kind: "tax", ready: false });
  // With another change already waiting, React puts off the updater below.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the waiting change is the point
  useEffect(() => setForm((p) => ({ ...p, ready: true })), []);
  useEffect(replayEarly, []);
  return (
    <>
      <select
        value={form.kind}
        onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}
        aria-label="Policy"
      >
        <option>tax</option>
        <option>ceiling</option>
      </select>
      <output>{form.kind}</output>
    </>
  );
}

it("a choice made before React starts is the page's choice afterwards", async () => {
  document.body.innerHTML = `<div>${renderToString(<Lab />)}</div>`;
  new Function(EARLY_SCRIPT)();
  const select = document.querySelector("select")!;
  select.value = "ceiling";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  const root = hydrateRoot(document.body.firstElementChild!, <Lab />);
  await vi.waitFor(() => expect(document.querySelector("output")!.textContent).toBe("ceiling"));
  expect(select.value).toBe("ceiling");
  root.unmount();
});
