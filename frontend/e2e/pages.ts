import { ECONOMICS, MATHS, PHYSICS } from "../src/lib/nav/foundations";
import { MENUS, pagesOf } from "../src/lib/nav/menus";

/** Every page with something on it to run, from the site's own lists: a new page is included. */
export const FOUNDATIONS_PAGES = [...PHYSICS, ...ECONOMICS, ...MATHS].map((m) => m.href);
export const LAB_PAGES = [
  "/",
  "/experiments",
  "/guide",
  "/faq",
  "/about",
  ...MENUS.map((m) => m.index.href),
  ...MENUS.flatMap(pagesOf).map((l) => l.href),
].filter((href) => !FOUNDATIONS_PAGES.includes(href));
