import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";

import { removeRow } from "@/lib/workspace/keepFocus";
import { PageKeyboard } from "./PageKeyboard";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

afterEach(cleanup);

/** jsdom lays nothing out, so a test says how wide a box and its table are. */
function widths(box: HTMLElement, client: number, scroll: number) {
  Object.defineProperty(box, "clientWidth", { configurable: true, value: client });
  Object.defineProperty(box, "scrollWidth", { configurable: true, value: scroll });
}

describe("PageKeyboard", () => {
  it("lets the keyboard into a table that is wider than its box, and names it", async () => {
    render(
      <main>
        <h2>Results</h2>
        <div className="table-scroll" data-testid="wide" />
        <div className="table-scroll" data-testid="fits" />
        <PageKeyboard />
      </main>,
    );
    const wide = screen.getByTestId("wide");
    widths(wide, 300, 700);
    widths(screen.getByTestId("fits"), 300, 300);
    window.dispatchEvent(new Event("resize"));
    await vi.waitFor(() => expect(wide).toHaveAttribute("tabindex", "0"));
    expect(screen.getByRole("group", { name: "Results (scrolls sideways)" })).toBe(wide);
    expect(screen.getByTestId("fits")).not.toHaveAttribute("tabindex");

    widths(wide, 800, 800); // the window grew: Tab no longer stops here
    window.dispatchEvent(new Event("resize"));
    await vi.waitFor(() => expect(wide).not.toHaveAttribute("tabindex"));
  });

  it("puts the focus on the first setting that needs changing", async () => {
    function Form() {
      const [bad, setBad] = useState(false);
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setBad(true);
          }}
        >
          <input aria-label="Mass" />
          <input aria-label="Speed" aria-invalid={bad} />
          <input aria-label="Angle" aria-invalid={bad} />
          <button>Run</button>
        </form>
      );
    }
    render(
      <main>
        <Form />
        <PageKeyboard />
      </main>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    await vi.waitFor(() => expect(screen.getByLabelText("Speed")).toHaveFocus());
  });

  it("brings an error that appears off the screen into view, and leaves one in view", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const at = vi.spyOn(Element.prototype, "getBoundingClientRect");
    function Page({ error }: { error: string | null }) {
      return (
        <main>
          {error && <p role="alert">{error}</p>}
          <PageKeyboard />
        </main>
      );
    }
    at.mockReturnValue({ top: 5000, bottom: 5040 } as DOMRect);
    const { rerender } = render(<Page error={null} />);
    rerender(<Page error="The disc does not fit in the box." />);
    await vi.waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1));

    rerender(<Page error={null} />);
    at.mockReturnValue({ top: 100, bottom: 140 } as DOMRect);
    rerender(<Page error="Another one." />);
    await new Promise((r) => setTimeout(r, 20));
    expect(scrolled).toHaveBeenCalledTimes(1);
    at.mockRestore();
  });
});

describe("removeRow", () => {
  function Rows() {
    const [rows, setRows] = useState(["a", "b", "c"]);
    return (
      <form>
        {rows.map((r, i) => (
          <button
            key={i}
            type="button"
            onClick={(e) =>
              removeRow(e.currentTarget, () => setRows(rows.filter((_, j) => j !== i)))
            }
          >
            Remove shock {i + 1}
          </button>
        ))}
        <button type="button">Remove step 1</button>
        <button type="button">Add shock</button>
        <output>{rows.join("")}</output>
      </form>
    );
  }

  it("moves to the row that took its place, then the last row, then Add", async () => {
    render(<Rows />);
    const user = userEvent.setup();
    const button = (name: string) => screen.getByRole("button", { name });
    await user.click(button("Remove shock 2"));
    expect(screen.getByRole("status")).toHaveTextContent("ac");
    expect(button("Remove shock 2")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(button("Remove shock 1")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(button("Add shock")).toHaveFocus();
  });
});
