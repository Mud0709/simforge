import localFont from "next/font/local";

/*
 * Typefaces for the pages that have their own look (docs/DESIGN.md, "One look per page"). All
 * of them are SIL Open Font License (the *-OFL.txt files beside them), Latin subset, served from this
 * app's own origin. A page imports only the face it uses, so other pages never download it.
 * Greek letters and maths symbols fall back to Source Serif 4 (layout.tsx).
 */

/** Projectile, "open sky": a tight grotesk set very large. */
export const interTight = localFont({
  src: [{ path: "./InterTight.woff2", weight: "300 800", style: "normal" }],
  display: "swap",
  variable: "--font-grotesk",
});

/** Orbits, "night crossing": a geometric sans with the feel of an old travel poster. */
export const jost = localFont({
  src: [{ path: "./Jost.woff2", weight: "300 700", style: "normal" }],
  display: "swap",
  variable: "--font-geo",
});

/** Collisions, "the workshop": a light, old-style serif for the quotation and the headings. */
export const cormorant = localFont({
  src: [
    { path: "./CormorantGaramond-Roman.woff2", weight: "300 700", style: "normal" },
    { path: "./CormorantGaramond-Italic.woff2", weight: "300 700", style: "italic" },
  ],
  display: "swap",
  variable: "--font-garamond",
});

/** Gas, "the listings": a plain, friendly sans for cards and numbers. */
export const figtree = localFont({
  src: [{ path: "./Figtree.woff2", weight: "400 800", style: "normal" }],
  display: "swap",
  variable: "--font-figtree",
});

/** Solow, "the skyline": a grotesk with a width axis, set wide for the title and numbers. */
export const archivo = localFont({
  src: [{ path: "./Archivo.woff2", weight: "100 900", style: "normal" }],
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
  variable: "--font-archivo",
});

/** Multiplier, "ripples": a high-contrast Didone for the one large number and the headings. */
export const bodoni = localFont({
  src: [
    { path: "./BodoniModa-Roman.woff2", weight: "400 900", style: "normal" },
    { path: "./BodoniModa-Italic.woff2", weight: "400 900", style: "italic" },
  ],
  display: "swap",
  variable: "--font-bodoni",
});

/** AD-AS, "the departure board": a condensed sans like the lettering on a station board. */
export const barlowCondensed = localFont({
  src: [
    { path: "./BarlowCondensed-500.woff2", weight: "500", style: "normal" },
    { path: "./BarlowCondensed-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-condensed",
});

/**
 * The site bar sits outside a page's own wrapper, so a page's typeface variable would not reach
 * it. A page renders this next to its content to define the variable for the whole document
 * while it is open (the style element leaves with the page).
 */
export function fontVar(name: string, font: { style: { fontFamily: string } }): string {
  return `:root{${name}:${font.style.fontFamily}}`;
}
