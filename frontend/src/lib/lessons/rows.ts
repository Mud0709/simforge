/** Settings that come in rows (blocks, discs, species), as a lesson names them: "b2-mass". */
type Row = Record<string, string>;

export const flatRows = (prefix: string, rows: readonly Row[]): Row =>
  Object.fromEntries(
    rows.flatMap((row, i) => Object.entries(row).map(([k, v]) => [`${prefix}${i + 1}-${k}`, v])),
  );

/** Takes the rows out again: the rows, and the settings that are not in any. */
export function takeRows<R extends Row>(prefix: string, values: Row): [R[], Row] {
  const rows: Row[] = [];
  const rest: Row = {};
  for (const [name, v] of Object.entries(values)) {
    const [, n, key] = name.match(new RegExp(`^${prefix}(\\d+)-(.+)$`)) ?? [];
    if (n && key) (rows[Number(n) - 1] ??= {})[key] = v;
    else rest[name] = v;
  }
  return [rows as R[], rest];
}

/** The settings a form already has, with a lesson's values. */
export const pick = <T extends Row>(from: Row, form: T): T =>
  Object.fromEntries(Object.keys(form).map((k) => [k, from[k] ?? form[k]])) as T;
