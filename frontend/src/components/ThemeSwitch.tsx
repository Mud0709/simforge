"use client";

import { useSyncExternalStore } from "react";

import { chooseTheme, isDark, onThemeChange } from "@/lib/theme";

/** Switches the site between light and dark. CSS picks the icon, so it is right from the start. */
export function ThemeSwitch() {
  const dark = useSyncExternalStore(onThemeChange, isDark, () => false);
  return (
    <button
      type="button"
      className="theme-switch"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => chooseTheme(isDark() ? "light" : "dark")}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="icon-moon" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
        <g className="icon-sun">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5" />
        </g>
      </svg>
    </button>
  );
}
