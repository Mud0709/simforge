import katex from "katex";
import "katex/dist/katex.min.css";

/**
 * A typeset formula. `tex` is always a literal written in this codebase, never user input, so
 * the generated markup is trusted. `throwOnError` is on: a typo fails loudly in the tests.
 */
export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = katex.renderToString(tex, {
    displayMode: block,
    throwOnError: true,
    output: "html",
  });
  return (
    <span
      className={block ? "tex tex-block" : "tex"}
      aria-label={tex.replace(/\\/g, " ")}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
