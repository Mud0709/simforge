/**
 * Splits a list of column names, one per line or comma-separated, dropping blanks. A name that
 * itself contains a comma ("GDP, US$") is kept whole when it is one of the `known` columns, or
 * when it is written in double quotes (a quote inside is doubled, as in a CSV file).
 */
export function parseNames(text: string, known: readonly string[] = []): string[] {
  const names = new Set(known.map((k) => k.trim()));
  return text.split("\n").flatMap((line) => splitLine(line, names));
}

function splitLine(line: string, known: ReadonlySet<string>): string[] {
  if (known.has(line.trim())) return [line.trim()];
  // Quoted names first; anything else runs to the next comma.
  const parts = line.match(/\s*"(?:[^"]|"")+"\s*(?=,|$)|[^,]+/g) ?? [];
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = (parts[i] ?? "").trim();
    if (part === "") continue;
    if (known.has(part)) {
      out.push(part);
      continue;
    }
    if (part.length > 2 && part.startsWith('"') && part.endsWith('"')) {
      out.push(part.slice(1, -1).replaceAll('""', '"').trim());
      continue;
    }
    // "GDP, US$, year": join pieces while they spell a known column, shortest first.
    let end = i + 1;
    while (
      end < parts.length &&
      !known.has(
        parts
          .slice(i, end + 1)
          .join(",")
          .trim(),
      )
    )
      end++;
    if (end < parts.length) {
      out.push(
        parts
          .slice(i, end + 1)
          .join(",")
          .trim(),
      );
      i = end;
    } else {
      out.push(part);
    }
  }
  return out;
}

/** The names in one line, those with a comma in double quotes, so the line can be pasted back. */
export function listNames(names: readonly string[]): string {
  return names.map((n) => (n.includes(",") ? `"${n.replaceAll('"', '""')}"` : n)).join(", ");
}
