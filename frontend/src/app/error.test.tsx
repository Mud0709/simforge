import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import ErrorPage from "./error";

describe("the app's error boundary", () => {
  it("explains the failure and offers to try again", async () => {
    const retry = vi.fn();
    render(<ErrorPage error={new RangeError("tEnd must be > 0")} retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong on this page");
    expect(screen.queryByText(/tEnd/)).not.toBeInTheDocument(); // no internal detail shown
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
