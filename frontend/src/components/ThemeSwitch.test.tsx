import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { THEME_SCRIPT } from "@/lib/theme";
import { ThemeSwitch } from "./ThemeSwitch";

const root = document.documentElement;
const open = (device: "light" | "dark") => {
  vi.stubGlobal("matchMedia", () => ({ matches: device === "dark", addEventListener: () => {} }));
  new Function(THEME_SCRIPT)();
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  delete root.dataset.theme;
});

it("follows the device until the other theme is picked, and remembers that", async () => {
  open("light");
  expect(root.dataset.theme).toBe("light");
  render(<ThemeSwitch />);
  const button = screen.getByRole("button", { name: "Dark mode" });
  await userEvent.click(button);
  expect(root.dataset.theme).toBe("dark");
  await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
  open("light"); // the next page load
  expect(root.dataset.theme).toBe("dark");
});

it("goes back to following the device when its own theme is picked", async () => {
  open("light");
  render(<ThemeSwitch />);
  await userEvent.click(screen.getByRole("button"));
  await userEvent.click(screen.getByRole("button"));
  open("dark"); // the device has turned dark since
  expect(root.dataset.theme).toBe("dark");
});
