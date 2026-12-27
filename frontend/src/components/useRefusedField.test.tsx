import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useRefusedField } from "./useRefusedField";

function Page({ bad }: { bad: boolean }) {
  const { refused, watch } = useRefusedField();
  return (
    <div {...watch}>
      <form aria-label="settings" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="mass">Mass m</label>
        <input id="mass" aria-invalid={bad} />
      </form>
      <p data-testid="said">{refused}</p>
    </div>
  );
}

it("names the refused setting beside Run until something is changed", () => {
  vi.useFakeTimers();
  render(<Page bad />);
  fireEvent.submit(screen.getByRole("form"));
  act(() => void vi.runAllTimers());
  expect(screen.getByTestId("said")).toHaveTextContent("“Mass m” needs changing.");
  fireEvent.change(screen.getByLabelText("Mass m"), { target: { value: "2" } });
  expect(screen.getByTestId("said")).toBeEmptyDOMElement();
  vi.useRealTimers();
});

it("says nothing when every setting is fine", () => {
  vi.useFakeTimers();
  render(<Page bad={false} />);
  fireEvent.submit(screen.getByRole("form"));
  act(() => void vi.runAllTimers());
  expect(screen.getByTestId("said")).toBeEmptyDOMElement();
  vi.useRealTimers();
});
