/**
 * Works out a line of arithmetic exactly as it is printed on a page, such as
 * "0.3 × 5 × 9.81 × cos(30°)". The pages use it to choose how many figures to print, so that a
 * student who types the printed numbers into a calculator gets the printed answer. The tests use
 * it to check every worked line.
 */

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const FUNCTIONS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  "tan⁻¹": (v) => (Math.atan(v) * 180) / Math.PI,
  "sin⁻¹": (v) => (Math.asin(v) * 180) / Math.PI,
  ln: Math.log,
  "√": Math.sqrt,
  "∛": Math.cbrt,
};
const TOKEN = /\s*(tan⁻¹|sin⁻¹|sin|cos|tan|ln|√|∛|π|\d+(?:\.\d+)?|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+|[()+−×÷°])/y;

/** The value of a printed line of arithmetic; throws on anything it can't read. */
export function evaluate(text: string): number {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const from = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`Can't read "${text.slice(from)}" in "${text}"`);
    tokens.push(match[1]!);
  }
  let at = 0;
  const take = (...wanted: string[]) =>
    wanted.includes(tokens[at] ?? "") ? tokens[at++] : undefined;

  function sum(): number {
    let value = product();
    for (let op = take("+", "−"); op; op = take("+", "−"))
      value = op === "+" ? value + product() : value - product();
    return value;
  }
  function product(): number {
    let value = signed();
    for (let op = take("×", "÷"); op; op = take("×", "÷"))
      value = op === "×" ? value * signed() : value / signed();
    return value;
  }
  function signed(): number {
    return take("−") ? -signed() : power();
  }
  function power(): number {
    const base = atom();
    const exponent = tokens[at];
    if (!exponent || !/^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+$/.test(exponent)) return base;
    at++;
    const digits = [...exponent].map((c) => (c === "⁻" ? "-" : RAISED.indexOf(c))).join("");
    return base ** Number(digits);
  }
  function atom(): number {
    const token = tokens[at++];
    if (token === undefined) throw new Error(`"${text}" stops too early`);
    if (token === "π") return Math.PI;
    if (token in FUNCTIONS) {
      const angle = /^(sin|cos|tan)$/.test(token);
      const { value, degrees } = bracket();
      if (angle !== degrees) throw new Error(`"${text}": ${token} needs an angle in degrees`);
      return FUNCTIONS[token]!(degrees ? (value * Math.PI) / 180 : value);
    }
    if (token === "(") {
      at--;
      return bracket().value;
    }
    const value = Number(token);
    if (Number.isNaN(value)) throw new Error(`Can't read "${token}" in "${text}"`);
    return value;
  }
  function bracket(): { value: number; degrees: boolean } {
    if (!take("(")) throw new Error(`"${text}" is missing a bracket`);
    const value = sum();
    const degrees = take("°") !== undefined;
    if (!take(")")) throw new Error(`"${text}" is missing a bracket`);
    return { value, degrees };
  }
  const value = sum();
  if (at < tokens.length) throw new Error(`Can't read "${tokens[at]}" in "${text}"`);
  return value;
}

/** A power as it is printed: 12 reads ¹². */
export const raised = (power: number) =>
  (power < 0 ? "⁻" : "") + [...String(Math.abs(power))].map((d) => RAISED[Number(d)]).join("");

/**
 * A number as a line of arithmetic prints it: 0.3, (−2), (1.5 × 10¹¹). Whole digits are never
 * rounded away, so a setting of 1013 reads 1013.
 */
export function printed(v: number, sig: number): string {
  const whole = Math.abs(v) < 1e6 ? Math.trunc(Math.abs(v)).toString().length : 0;
  const rounded = Number(v.toPrecision(Math.max(sig, whole)));
  const size = Math.abs(rounded);
  if (size !== 0 && (size >= 1e6 || size < 1e-3)) {
    const [digits, power] = rounded.toExponential().split("e") as [string, string];
    return `(${digits.replace("-", "−")} × 10${raised(Number(power))})`;
  }
  return rounded < 0 ? `(−${size})` : String(rounded);
}
