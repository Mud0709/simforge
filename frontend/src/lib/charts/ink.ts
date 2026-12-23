/**
 * The colour of data drawn in "black": the page's text colour, so it is dark on the light theme
 * and light on the dark one. SVG reads the variable itself; `PlotlyChart` swaps in its value,
 * because Plotly does not understand CSS variables. It does so in the `color` of a trace's line,
 * marker and error bars only.
 */
export const INK = "var(--fg)";
