import localFont from "next/font/local";

/*
 * The base theme's typeface (docs/DESIGN.md, section 10). SIL Open Font License (figtree-OFL.txt
 * beside it), Latin subset, served from this app's own origin. Only pages in the base theme
 * import it, so other pages never download it. Greek letters and maths symbols fall back to
 * Source Serif 4 (layout.tsx), which also sets the page titles.
 */
export const figtree = localFont({
  src: [{ path: "./Figtree.woff2", weight: "400 800", style: "normal" }],
  display: "swap",
  variable: "--font-figtree",
});

/**
 * The site bar sits outside a page's own wrapper, so a page's typeface variable would not reach
 * it. A page renders this next to its content to define the variable for the whole document
 * while it is open (the style element leaves with the page).
 */
export function fontVar(name: string, font: { style: { fontFamily: string } }): string {
  return `:root{${name}:${font.style.fontFamily}}`;
}
