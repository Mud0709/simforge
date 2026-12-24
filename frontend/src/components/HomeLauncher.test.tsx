import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { HomeLauncher } from "./HomeLauncher";

// Reduced motion jumps to the landing, so no clock is needed.
beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
afterEach(() => vi.unstubAllGlobals());

it("launches, then says how a new angle compares", async () => {
  render(<HomeLauncher />);
  await userEvent.click(screen.getByRole("button", { name: "Launch" }));
  expect(screen.getByRole("status")).toHaveTextContent("The ball landed 35.3 m away");

  fireEvent.change(screen.getByRole("slider", { name: /Angle/ }), { target: { value: "45" } });
  expect(screen.getByRole("status")).toHaveTextContent("Guess, then press Launch");
  await userEvent.click(screen.getByRole("button", { name: "Launch" }));
  expect(screen.getByRole("status")).toHaveTextContent("It went further: 40.8 m instead of 35.3 m");
});

it("opens on a landed throw, and a replay is not compared with itself", async () => {
  render(<HomeLauncher />);
  expect(screen.getByRole("status")).toHaveTextContent("The ball landed 35.3 m away");
  await userEvent.click(screen.getByRole("button", { name: "Launch" }));
  await userEvent.click(screen.getByRole("button", { name: "Launch" }));
  expect(screen.getByRole("status")).toHaveTextContent("The ball landed 35.3 m away");
});
