/**
 * Reads a formula typed on one line, such as "v = √(2E ÷ m)", into the pieces that proper notation
 * needs: stacked fractions, roots over all their terms, raised and lowered parts. `Maths` draws
 * them. Nothing is worked out or reordered here, and text that is not a formula stays as it is.
 */

export type Kind = "variable" | "number" | "word" | "name" | "letter";

export type Node =
  /** Spaces, signs and punctuation, exactly as typed. */
  | { is: "text"; text: string }
  /** A letter, number or word; `letter` is a {v} of a lesson, drawn in the page's own way. */
  | { is: "atom"; text: string; kind: Kind }
  | { is: "sub" | "sup"; inside: Node[]; glyph?: string }
  | { is: "group"; open: string; close: string; inside: Node[] }
  | { is: "fraction"; top: Node[]; bottom: Node[] }
  | { is: "root"; inside: Node[]; index?: string };

export interface Reading {
  nodes: Node[];
  /** Whether there is anything to draw differently from the typed line. */
  rich: boolean;
}

const RAISED: Record<string, string> = Object.fromEntries(
  [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿᵏᵍᵀᵉ"].map((c, i) => [c, [..."0123456789−+nkgTe"][i]!]),
);
const PARTS: Record<string, [string, string]> = {
  "½": ["1", "2"],
  "⅓": ["1", "3"],
  "⅔": ["2", "3"],
  "¼": ["1", "4"],
  "⅖": ["2", "5"],
};
const CLOSES: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

const FUNCTIONS = new Set("sin cos tan cot arctan arcsin ln log exp max min".split(" "));
/** Symbols of more than two small letters that are products, not words. */
const PRODUCTS = new Set(["mgh", "mvr"]);
const SMALL_WORDS = new Set("dd of in to is at or by be so on no we it as up an if".split(" "));
/** Words that end a fraction: "so x = …", "Use p ÷ T". */
const STOPS = new Set(
  (
    "so with when where and or for if by is are was be use then that than gives only whose while " +
    "divide multiply add turn from find minus plus equals here it but as because not to until before after"
  ).split(" "),
);
const NAMES = new Set(
  (
    "PED PES YED TR CS PS DWL AD AS MR MC AC MPS MPT MPM MPC MPB MSB MSC GDP GNI IQR KE PE SR " +
    "Var MeV eV fm"
  ).split(" "),
);
const UNITS = new Set(
  (
    "m s kg N J K V A W C T Hz rad mol eV MeV Pa kPa kJ km cm mm nm Ω pc h days hours min year " +
    "steps orbit u L ms μm lux"
  ).split(" "),
);
/** Letters typed side by side that belong below the line: Qd is Q with a small d. Others need "_". */
const LOWERED =
  /^(%?Δ?)(?:(Q)([dst])|(P)([cpsf]|max|min)|(E)([kp])|(F)([bd])|([vmλ])(max|min)|(Y)(p)|(μ)([ds])|(θ)(c)|(S)(xy|xx|yy)|(W)(min))$/u;

const TOKEN = new RegExp(
  [
    String.raw`\{(?<letter>[^{}]+)\}`,
    String.raw`(?<space>\s+)`,
    String.raw`(?<root>⁴√|∛|√|sqrt(?=\())`,
    String.raw`(?<script>[_^](?=[\p{L}\d∞({−-]))`,
    String.raw`(?<number>\d+(?:[.,]\d+)*%?)`,
    String.raw`(?<raised>[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿᵏᵍᵀᵉ]+)`,
    String.raw`(?<word>\p{Ll}{2,}(?:-\p{Ll}{2,})+|%?[\p{L}∂](?:(?![ⁿᵏᵍᵀᵉ])[\p{L}\p{M}\d₀-₉′’'*☉])*|[%$£](?=\s))`,
    String.raw`(?<part>[½⅓⅔¼⅖])`,
    String.raw`(?<over>[÷/])`,
    String.raw`(?<open>[([{])`,
    String.raw`(?<close>[)\]}])`,
    String.raw`(?<sign>[\s\S])`,
  ].join("|"),
  "uy",
);

type Token = { type: string; text: string; from: number; to: number };

function tokens(text: string): Token[] {
  const out: Token[] = [];
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    const [type, value] = Object.entries(m.groups!).find(([, v]) => v !== undefined)!;
    out.push({ type, text: value!, from: m.index, to: TOKEN.lastIndex });
  }
  return out;
}

const text = (s: string): Node => ({ is: "text", text: s });
const atom = (s: string, kind: Kind): Node => ({ is: "atom", text: s, kind });

function kindOf(word: string): Kind {
  if (FUNCTIONS.has(word) || NAMES.has(word.replace(/^Δ/, ""))) return "name";
  if (SMALL_WORDS.has(word) || /^[%$£]$/.test(word)) return "word";
  if (/^\p{Lu}?[\p{Ll}\p{M}’'-]{3,}$/u.test(word) && /[a-z]{2}/.test(word))
    return PRODUCTS.has(word) ? "variable" : "word";
  return /^\p{Lu}\p{Ll}{2,}/u.test(word) ? "word" : "variable";
}

const isText = (n: Node | undefined) => n?.is === "text";
const isSpace = (n: Node | undefined) => n?.is === "text" && /^\s+$/.test(n.text);
const isTimes = (n: Node | undefined) => n?.is === "text" && /^[×·]$/.test(n.text);
const isAtom = (n: Node | undefined, kind: Kind) => n?.is === "atom" && n.kind === kind;
/** "a" may be the word or the letter. */
const isArticle = (n: Node | undefined) => n?.is === "atom" && n.text === "a";
const isWord = (n: Node | undefined) => isAtom(n, "word") || isArticle(n);
/** GDP goes with the words around it: "nominal GDP". */
const joinsWords = (n: Node | undefined) => isWord(n) || (isAtom(n, "name") && !isFunction(n));
const isBar = (n: Node | undefined) => n?.is === "text" && n.text === "|";
const isFunction = (n: Node | undefined) => n?.is === "atom" && FUNCTIONS.has(n.text);
const stops = (n: Node | undefined) => n?.is === "atom" && STOPS.has(n.text.toLowerCase());

/** The same nodes as one typed line. */
export function plain(nodes: readonly Node[]): string {
  return nodes
    .map((n): string => {
      if (n.is === "text" || n.is === "atom") return n.text;
      if (n.is === "group") return n.open + plain(n.inside) + n.close;
      if (n.is === "fraction") return `(${plain(n.top)})/(${plain(n.bottom)})`;
      if (n.is === "root") return `${n.index ?? ""}√(${plain(n.inside)})`;
      return n.glyph ?? (n.is === "sub" ? "_" : "^") + plain(n.inside);
    })
    .join("");
}

/** The brackets round a whole numerator, denominator or root are not needed: the line does it. */
const unwrapped = (nodes: Node[]): Node[] =>
  nodes.length === 1 && nodes[0]!.is === "group" && nodes[0]!.open !== "{"
    ? nodes[0]!.inside
    : nodes;

/** m², kg or (kg K). */
const isUnit = (nodes: Node[]) =>
  plain(nodes)
    .replace(/[()⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, "")
    .split(/\s/)
    .every((u) => UNITS.has(u));

class Reader {
  private at = 0;
  private readonly all: Token[];

  /** `whole`: the line is a formula. Otherwise it is a sentence that may have formulas in it. */
  constructor(
    source: string,
    private readonly whole: boolean,
  ) {
    this.all = tokens(source);
  }

  read(): Node[] {
    const out: Node[] = [];
    while (this.at < this.all.length) {
      out.push(...this.list());
      const closer = this.all[this.at++];
      if (closer) out.push(text(closer.text)); // a bracket nobody opened
    }
    return out;
  }

  private list(): Node[] {
    const out: Node[] = [];
    for (let t = this.all[this.at]; t && t.type !== "close"; t = this.all[this.at])
      if (t.type === "over") this.over(out);
      else out.push(...this.next(out.at(-1)));
    return tidied(out);
  }

  /** The next piece, which may be raised, lowered or a bracket with everything in it. */
  private next(before: Node | undefined): Node[] {
    const t = this.all[this.at++]!;
    const after = this.all[this.at];
    switch (t.type) {
      case "letter":
        return [atom(t.text, "letter")];
      case "number":
        return [atom(t.text, "number")];
      case "word": {
        if (t.text === "pi") return [atom("π", "variable")];
        const low = LOWERED.exec(t.text)
          ?.slice(1)
          .filter((g) => g !== undefined);
        if (low)
          return [
            atom(low[0]! + low[1]!, "variable"),
            { is: "sub", inside: [atom(low[2]!, low[2]!.length > 2 ? "word" : "variable")] },
          ];
        if (t.text === "πe")
          return [atom("π", "variable"), { is: "sup", inside: [atom("e", "variable")] }];
        return [atom(t.text, kindOf(t.text))];
      }
      case "raised": {
        const inside = [...t.text].map((c) => RAISED[c]!).join("");
        return [{ is: "sup", glyph: t.text, inside: [atom(inside, /[a-z]/i.test(inside) ? "variable" : "number")] }]; // prettier-ignore
      }
      case "script":
        return this.script(t, before);
      case "part": {
        const [top, bottom] = PARTS[t.text]!;
        if (before?.is === "atom" && before.kind !== "number" && !isWord(before))
          return [{ is: "sub", inside: [atom(t.text, "number")] }];
        const counts = isAtom(before, "number");
        const leads =
          after &&
          (/^(word|letter|root|open)$/.test(after.type) ||
            /^[|·]$/.test(after.text) ||
            (after.type === "space" && /[×·]/.test(this.all[this.at + 1]?.text ?? "")));
        return !counts && (this.whole || leads)
          ? [{ is: "fraction", top: [atom(top, "number")], bottom: [atom(bottom, "number")] }]
          : [text(t.text)];
      }
      case "root": {
        const index = { "∛": "3", "⁴√": "4" }[t.text];
        if (!after || !/^(word|number|letter|open)$/.test(after.type)) return [text(t.text)];
        const inside = this.next(undefined);
        while (this.all[this.at]?.type === "raised" && inside[0]?.is !== "group")
          inside.push(...this.next(inside.at(-1)));
        return [{ is: "root", inside: unwrapped(inside), index }];
      }
      case "open": {
        const inside = this.list();
        const close = this.all[this.at]?.text;
        if (close) this.at++;
        return close === CLOSES[t.text]
          ? [{ is: "group", open: t.text, close: close!, inside }]
          : [text(t.text), ...inside, ...(close ? [text(close)] : [])];
      }
      default:
        return [text(t.text)];
    }
  }

  /** x_t, Y_{t-1}, ρ^(t − s). A name such as steps_per_orbit is left alone. */
  private script(t: Token, before: Node | undefined): Node[] {
    const is = t.text === "_" ? "sub" : "sup";
    const first = this.all[this.at]!;
    if (!before || isText(before) || (is === "sub" && !this.lowers(before))) {
      this.at++;
      return [text(t.text + first.text)];
    }
    // Lesson letters are {v}, so a lone "{t}" after "_" arrives as one.
    if (first.type === "letter") {
      this.at++;
      return [{ is, inside: new Reader(first.text, false).flat() }];
    }
    if (first.type === "open") {
      const from = this.at;
      let depth = 0;
      do {
        const type = this.all[this.at++]?.type;
        if (type === "open") depth++;
        else if (type === "close") depth--;
      } while (depth > 0 && this.at < this.all.length);
      return [{ is, inside: flat(this.all.slice(from + 1, this.at - 1)) }];
    }
    const taken: Token[] = [];
    if (/^[−-]$/.test(first.text)) taken.push(this.all[this.at++]!);
    if (this.all[this.at]) taken.push(this.all[this.at++]!);
    return [{ is, inside: flat(taken) }];
  }

  /** Σ, x, KE: a symbol, not a name such as steps_per_orbit or a column called co2_ppm. */
  private lowers(base: Node): boolean {
    if (base.is !== "atom" || base.kind === "letter") return true;
    const letters = base.text.normalize("NFD").replace(/[\p{M}*′'’]/gu, "");
    return this.whole
      ? base.kind !== "word" && letters.length < 4
      : /^\p{L}{1,3}$/u.test(letters) &&
          !isWord(base) &&
          (letters.length < 3 || /^Δ/.test(letters));
  }

  /** What is raised or lowered stays on one line, where a stacked fraction would be tiny. */
  flat(): Node[] {
    return flat(this.all);
  }

  /** "÷" or "/": takes what is before it off `out` and puts the fraction there. */
  private over(out: Node[]) {
    const sign = this.all[this.at++]!;
    const start = this.at;
    const gap = this.all[this.at]?.type === "space" ? this.all[this.at++]!.text : "";
    const bottom = this.bottom();
    const near = numeratorOf(out, this.whole, "near");
    if (
      bottom.length === 0 ||
      near.length === 0 ||
      (sign.text === "/" && !this.divides(near, bottom))
    ) {
      this.at = start;
      out.push(text(sign.text));
      return;
    }
    while (isSpace(out.at(-1))) out.pop();
    const top = numeratorOf(out, this.whole, "all");
    out.length -= top.length;
    const only = top.length === 1 ? top[0]! : undefined;
    // a ÷ b ÷ c is a over b × c.
    out.push(
      only?.is === "fraction"
        ? { ...only, bottom: [...only.bottom, text(` ×${gap || " "}`), ...bottom] }
        : { is: "fraction", top: unwrapped(top), bottom: unwrapped(bottom) },
    );
  }

  /** In a sentence "/" may be part of a unit (m/s) or between words (mean / expected). */
  private divides(top: Node[], bottom: Node[]): boolean {
    if (this.whole) return true;
    if (isAtom(top.at(-1), "word") || isAtom(bottom[0], "word") || (isUnit(top) && isUnit(bottom)))
      return false;
    if (/^n$/.test(plain(top)) && /^a$/.test(plain(bottom))) return false;
    const numbers = [top, bottom].every((ns) => ns.length === 1 && isAtom(ns[0], "number"));
    return !numbers || (plain(top).length === 1 && plain(bottom).length === 1);
  }

  private bottom(): Node[] {
    const out: Node[] = [];
    for (let t = this.all[this.at]; t; t = this.all[this.at]) {
      if (t.type === "close") break;
      if (out.filter(isBar).length % 2 === 1) {
        out.push(...(t.type === "over" ? (this.at++, [text(t.text)]) : this.next(out.at(-1))));
        continue;
      }
      if (t.type === "over") break;
      if (t.type === "space") {
        const next = this.all[this.at + 1];
        const last = out.at(-1);
        const word = next?.type === "word" && joinsWords(atom(next.text, kindOf(next.text)));
        const goesOn =
          next &&
          (isFunction(last) ||
            (joinsWords(last) &&
              !(isArticle(last) && out.length === 1) &&
              word &&
              !STOPS.has(next.text)) ||
            (isWord(last) &&
              next.type === "number" &&
              (this.whole || (last?.is === "atom" && last.text === "year"))) ||
            (isAtom(last, "number") && next.type === "word" && UNITS.has(next.text)));
        if (!goesOn) break;
        this.at++;
        out.push(text(t.text));
        continue;
      }
      if (t.type === "sign" && t.text !== "|" && !(out.length === 0 && /[−-]/.test(t.text))) break;
      out.push(...this.next(out.at(-1)));
    }
    return out;
  }
}

function flat(list: Token[]): Node[] {
  return list.map((t) =>
    t.type === "word"
      ? atom(t.text, kindOf(t.text))
      : t.type === "number"
        ? atom(t.text, "number")
        : text(t.type === "letter" ? `{${t.text}}` : t.text),
  );
}

/** The end of `out` that a division sign divides, or only the part `near` it, up to a space. */
function numeratorOf(out: readonly Node[], whole: boolean, reach: "near" | "all"): Node[] {
  let from = out.length;
  while (isSpace(out[from - 1])) from--;
  const end = from;
  const back = () => {
    let bars = 0;
    // Inside |a − b| the signs and spaces belong to it too.
    while (from > 0 && (!isText(out[from - 1]) || isBar(out[from - 1]) || bars % 2 === 1))
      if (isBar(out[--from])) bars++;
  };
  back();
  if (from === end || reach === "near") return out.slice(from, end);
  for (;;) {
    let i = from;
    while (isSpace(out[i - 1])) i--;
    if (isTimes(out[i - 1])) {
      i--;
      while (isSpace(out[i - 1])) i--;
      const was = from;
      from = i;
      back();
      const part = out.slice(from, i);
      // Another fraction further left stays a factor of its own.
      if (part.length > 0 && !part.some((n) => n.is === "fraction") && !stops(part[0])) continue;
      from = was;
      break;
    }
    const before = out[i - 1];
    if (i === from || !before || isText(before) || stops(before)) break;
    const now = out[from];
    const joins =
      isFunction(before) ||
      (joinsWords(before)
        ? (joinsWords(now) && !isArticle(now)) || (whole && isAtom(now, "number"))
        : !joinsWords(now));
    if (!joins || before.is === "fraction") break;
    from = i;
    back();
  }
  return out.slice(from, end);
}

/** Brackets that hold one fraction and nothing else are dropped where it is a factor: y × (a ÷ b). */
function tidied(nodes: Node[]): Node[] {
  return nodes.map((n, i) => {
    // "fissions a second": the word, not the letter.
    if (isArticle(n) && isAtom(nodes[i - 2], "word") && isAtom(nodes[i + 2], "word"))
      return atom("a", "word");
    if (n.is !== "group" || n.inside.length !== 1 || n.inside[0]!.is !== "fraction") return n;
    const [before, after] = [nodes[i - 1], nodes[i + 1]];
    const alone = (!before || isText(before)) && (!after || isSpace(after));
    return alone && (isTimes(nodes[i - 2]) || isTimes(nodes[i + 2])) ? n.inside[0]! : n;
  });
}

const isRich = (n: Node): boolean =>
  n.is === "fraction" ||
  n.is === "root" ||
  n.is === "sub" ||
  (n.is === "sup" && (!n.glyph || n.inside.some((c) => isAtom(c, "variable")))) ||
  (n.is === "group" && n.inside.some(isRich));

/** Whether a piece stands taller than a line, so that its brackets have to grow. */
export const isTall = (nodes: readonly Node[]): boolean =>
  nodes.some(
    (n) => n.is === "fraction" || ((n.is === "group" || n.is === "root") && isTall(n.inside)),
  );

/** `whole`: the text is a formula. Otherwise it is a sentence that may have formulas in it. */
export function parse(source: string, whole: boolean): Reading {
  const nodes = new Reader(source, whole).read();
  return { nodes, rich: nodes.some(isRich) };
}
