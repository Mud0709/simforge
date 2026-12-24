import { render } from "@testing-library/react";

import type { OpenedResult } from "@/lib/runs/openedRun";
import { KeptNote } from "./KeptNote";

const text = (result: OpenedResult | undefined, lost = false) =>
  render(<KeptNote result={result} lost={lost} />).container.textContent;
const shown = (identical: boolean | null) =>
  ({ status: "shown", identical, response: {} }) as unknown as OpenedResult;

it("says what became of the run, and never calls a different result the same", () => {
  expect(text({ status: "working" })).toMatch(
    /settings .* are back\. Working its result out again/,
  );
  expect(text(shown(true))).toMatch(
    /^The page was reloaded, .* are back\. Start from the defaults$/,
  );
  expect(text(shown(false))).toMatch(/are back\. .* Not every digit matches the saved one/);
  expect(text({ status: "failed", message: "no answer" })).toMatch(/can't be shown: no answer/);
  expect(text(undefined, true)).toMatch(/could not be opened again/);
});
