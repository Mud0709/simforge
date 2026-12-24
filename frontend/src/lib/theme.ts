/**
 * Light or dark. `data-theme` on <html> always holds the one in use, and globals.css reads it.
 * The site follows the device until a visitor picks the other one, which this browser remembers.
 * Picking the device's own theme again goes back to following it.
 */
const KEY = "simforge.theme";

/** Runs before the first paint, so a page never flashes in the wrong colours. */
export const THEME_SCRIPT = `(() => {
  const device = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let kept = null;
    try { kept = localStorage.getItem("${KEY}"); } catch {}
    const theme = kept === "dark" || kept === "light" ? kept : device.matches ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
  };
  apply();
  device.addEventListener("change", apply);
})();`;

export const isDark = () => document.documentElement.dataset.theme === "dark";

/** Calls `f` whenever the theme changes, whether by the button or the device. */
export function onThemeChange(f: () => void): () => void {
  const seen = new MutationObserver(f);
  seen.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => seen.disconnect();
}

export function chooseTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  const device = window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  try {
    if (theme === device) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}
