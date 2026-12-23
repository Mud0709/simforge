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
  return (
    <picture>
      <source srcSet={`/guide/${name}-dark.webp`} media="(prefers-color-scheme: dark)" />
      {/* next/image has no <picture> source for the dark twin. */}
      {}
      <img
        src={`/guide/${name}.webp`}
        width={width}
        height={height}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
      />
    </picture>
  );
}
