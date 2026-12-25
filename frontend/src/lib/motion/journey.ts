/**
 * Moving between pages. React and the browser swap the pages and take a picture of each
 * (`PageTransition`); this file says which piece of the old page becomes which piece of the new
 * one, by giving both the same `view-transition-name` for the length of the move:
 *
 * - `surface`: the row, card or menu link that was chosen grows into the simulator. On the way
 *   back the simulator shrinks into the row that leads to it.
 * - `words`: the question glides to its place under the page's title, and back.
 * - `figure`: a lab's drawing goes from its card to the top of the lab's page.
 *
 * The names are put on by hand because the same row can be a start on one click and an end on the
 * next, and two elements with one name would make the browser drop the animation. The look of
 * each move is in app/motion.css.
 */
const SIMULATOR = ".ws-view, .bench-result";
const ROW = ".questions li, .module";
const WORDS = ".question, .module-question";
const PRESSABLE = "a, button, input, select, textarea, label, summary";
/** Longer than the longest move, for pages that change without one. */
const DONE_MS = 1500;
/**
 * Longer than a browser needs to take its picture of the old page: at most 0.24 s measured, and
 * 0.54 s right after a page has loaded.
 */
const PICTURE_MS = 800;

export const stillPlease = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const pathOf = (href: string) => new URL(href, location.href).pathname.replace(/(.)\/$/, "$1");

/** The move on screen. Kept by hand: many browsers that animate can't say what is running. */
let move: ViewTransition | null = null;

let named: HTMLElement[] = [];
/** The page that is being left, from the click until the next page is drawn. */
let from: string | null = null;

function clearNames() {
  named.forEach((el) => el.style.removeProperty("view-transition-name"));
  named = [];
  delete document.documentElement.dataset.grows;
}

function name(el: Element | null | undefined, as: string) {
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
  el.style.setProperty("view-transition-name", as);
  named.push(el as HTMLElement);
}

/** Whether an element has a size and is on screen, `scrolled` pixels down the page. */
function inSight(el: Element | null | undefined, scrolled = window.scrollY): el is Element {
  const box = el?.getBoundingClientRect();
  if (!box || box.width === 0) return false;
  const top = box.top + window.scrollY - scrolled;
  return top < window.innerHeight && top + box.height > 0;
}

/** A link to another page of the site was chosen: name what will travel. */
function depart(link: HTMLAnchorElement) {
  clearNames();
  from = location.pathname;
  if (stillPlease()) return;
  const view = document.querySelector(`main :is(${SIMULATOR})`);
  if (inSight(view)) {
    name(view, "surface");
    name(document.querySelector("main .lab-header > p"), "words");
  } else {
    const row = link.closest(ROW) ?? link;
    name(row, "surface");
    name(row.querySelector(WORDS), "words");
    name(link.closest(".home-more")?.parentElement?.querySelector(".carried-figure"), "figure");
  }
}

/** The new page is in the document but not yet on screen: name where those pieces land. */
function arrive(page: HTMLElement) {
  if (from === null) return;
  const old = from;
  from = null;
  clearNames();
  if (stillPlease()) return;
  // A new page opens at its top, but the browser may not have scrolled there yet.
  const view = page.querySelector(SIMULATOR);
  if (inSight(view, 0)) {
    name(view, "surface");
    name(page.querySelector(".lab-header > p"), "words");
  } else {
    const row = [...page.querySelectorAll<HTMLAnchorElement>("a[href]")]
      .find((a) => a.closest(ROW) && pathOf(a.href) === old && inSight(a, 0))
      ?.closest(ROW);
    name(row, "surface");
    name(row?.querySelector(WORDS), "words");
    name(page.querySelector(".page-header .carried-figure"), "figure");
  }
  // Only a card that really turns into something looks like a card on the way.
  if (named.some((el) => el.style.getPropertyValue("view-transition-name") === "surface"))
    document.documentElement.dataset.grows = inSight(view, 0) ? "out" : "in";
  // A name left behind would clash with the next move, unless that one has already begun.
  const mine = named;
  const done = () => named === mine && from === null && clearNames();
  if (move) move.finished.then(done, done);
  else setTimeout(done, DONE_MS);
}

/** The pieces of a page that come in one after another, top to bottom. */
const PIECES = [
  ".page-header > *",
  ".lab-header > *",
  ".ws-parameters",
  ".bench-controls",
  ".bench-run",
  ".ws-view",
  ".bench-result",
  ".ws-below > *",
  ".home-labs > *",
  ".modules > *",
  ".site-page > section",
].join(", ");

/** Let the pieces of a new page rise into place in turn. They work and can be read throughout. */
function comeIn(page: HTMLElement) {
  if (stillPlease()) return;
  const pieces = [...page.querySelectorAll<HTMLElement>(PIECES)].filter(
    (el) => inSight(el, 0) && !named.includes(el),
  );
  pieces.forEach((el, i) =>
    el.animate?.(
      [
        { opacity: 0, transform: "translateY(22px)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 480,
        delay: 60 + 35 * Math.min(i, 8),
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      },
    ),
  );
}

/** Set once the first page is drawn: that one is simply there, only later pages move in. */
let visited = false;

/** A page is in the document, before the browser takes its picture of it. */
export function pageDrawn(page: HTMLElement) {
  if (visited) {
    arrive(page);
    comeIn(page);
  }
  visited = true;
}

/** Part of a page that had to wait for its data. Drawn along with its page, it does nothing. */
export function partDrawn(part: HTMLElement) {
  if (visited && from === null) comeIn(part);
}

/**
 * Remember each move that React starts, from before its page is drawn until it is over.
 *
 * The browser first takes a picture of the old page and only then lets React draw the new one.
 * After a click within moments of a page loading, Chromium sometimes takes no picture until its
 * own limit of 4 s, and the site looks frozen. Such a move is skipped: the new page simply appears.
 */
function watchMoves() {
  if (!document.startViewTransition) return;
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = (options) => {
    const draw = typeof options === "function" ? options : options?.update;
    const update = () => {
      clearTimeout(late);
      return draw?.();
    };
    const mine = (move = start(
      typeof options === "object" && options ? { ...options, update } : update,
    ));
    const late = setTimeout(() => mine.skipTransition(), PICTURE_MS);
    const over = () => {
      if (move === mine) move = null;
    };
    mine.finished.then(over, over);
    return mine;
  };
}

/** Listen for the whole visit. Capture, so that the names are on before the router starts. */
export function watchClicks() {
  watchMoves();
  /** The last press, until its click has been dealt with: where it was, and on what. */
  let press: { x: number; y: number; on: Element | null; hurried: boolean } | null = null;
  document.addEventListener(
    "pointerdown",
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      // The browser gives an arriving page no clicks: they land on the root element. Someone who
      // presses already has seen enough: finish the animation now, and pass a plain click on to
      // what is under it (below). A slider or list only gets the focus, and needs a second press.
      const hurried = !!move || target === document.documentElement;
      press = { x: e.clientX, y: e.clientY, on: target?.closest(PRESSABLE) ?? null, hurried };
      move?.skipTransition();
    },
    { capture: true },
  );
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      const last = press;
      if (e.isTrusted) press = null;
      const still = last && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 10;
      if (last?.hurried && e.isTrusted && !target?.closest(PRESSABLE)) {
        if (!still || modified) return;
        // The new click stands for this one: a menu would take this one as a click elsewhere.
        e.stopImmediatePropagation();
        // Only once the animation is gone can the browser say what was under it.
        const passOn = () => {
          const under = document.elementFromPoint(e.clientX, e.clientY)?.closest(PRESSABLE);
          if (!(under instanceof HTMLElement)) return;
          under.focus();
          under.click();
        };
        if (move) move.finished.then(passOn, passOn);
        else passOn();
        return;
      }
      // After a run the page scrolls to its answer. A button that left the pointer that way, and not
      // because the pointer moved, was still pressed; the browser gives the click to what is round it.
      const on = last?.on;
      if (e.isTrusted && still && !modified && on && on !== target && target?.contains(on)) {
        e.stopImmediatePropagation();
        if (on instanceof HTMLElement) on.click();
        return;
      }
      const link = target?.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download") || modified || e.button !== 0)
        return;
      if (link.origin === location.origin && link.pathname !== location.pathname) depart(link);
    },
    { capture: true },
  );
}
