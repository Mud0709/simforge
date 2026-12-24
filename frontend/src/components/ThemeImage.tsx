/** A picture of the app with a dark twin: `name.webp` and `name-dark.webp` in public/guide. */
export function ThemeImage({
  name,
  width,
  height,
  alt,
  eager = false,
}: {
  name: string;
  width: number;
  height: number;
  alt: string;
  /** For a picture at the top of a page, which should not wait. */
  eager?: boolean;
}) {
  const img = (file: string, theme: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- next/image can't choose by theme
    <img
      className={theme}
      src={`/guide/${file}.webp`}
      width={width}
      height={height}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
    />
  );
  // CSS hides the one that doesn't match, and a hidden lazy picture is never fetched.
  return (
    <span className="theme-image">
      {img(name, "in-light")}
      {img(`${name}-dark`, "in-dark")}
    </span>
  );
}
