/** Pure search helpers for Spotlight: fuzzy matching and an inline calculator (recursive descent, no eval). */

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
  abs: Math.abs,
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

/** Evaluates arithmetic like "2*(3+4)^2 / sqrt(16)"; returns null for anything that is not a complete expression. */
export function evaluate(input: string): number | null {
  const src = input.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, ".").toLowerCase();
  if (!/^[\d.+\-*/^%()a-z]+$/.test(src)) return null;
  let pos = 0;
  const peek = () => src[pos] ?? "";

  const expr = (): number => {
    let value = term();
    while (peek() === "+" || peek() === "-") value = src[pos++] === "+" ? value + term() : value - term();
    return value;
  };
  const term = (): number => {
    let value = unary();
    while (peek() && "*/%".includes(peek())) {
      const op = src[pos++];
      const right = unary();
      if (op === "*") value *= right;
      else if (op === "/") value /= right;
      else value %= right;
    }
    return value;
  };
  // Unary minus binds looser than ^, so -2^2 = -4 as in maths.
  const unary = (): number => {
    if (peek() === "-") {
      pos++;
      return -unary();
    }
    if (peek() === "+") pos++;
    return power();
  };
  const power = (): number => {
    const base = atom();
    if (peek() !== "^") return base;
    pos++;
    return base ** unary();
  };
  const atom = (): number => {
    if (peek() === "(") {
      pos++;
      const value = expr();
      if (src[pos++] !== ")") throw new Error("unbalanced");
      return value;
    }
    const number = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(pos));
    if (number) {
      pos += number[0].length;
      return Number(number[0]);
    }
    const word = /^[a-z]+/.exec(src.slice(pos))?.[0] ?? "";
    pos += word.length;
    const fn = FUNCTIONS[word];
    if (fn && peek() === "(") return fn(atom());
    const constant = CONSTANTS[word];
    if (constant === undefined) throw new Error(`unknown ${word}`);
    return constant;
  };

  try {
    const value = expr();
    return pos === src.length && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** True when the query is worth showing as a calculation (a bare number is not). */
export const looksLikeMath = (query: string) => /[-+*/^%×÷(]/.test(query) && evaluate(query) !== null;

/**
 * Scores how well `query` fuzzy-matches `text`; higher is better, null means no match.
 * Every query character must appear in `text` in order (case-insensitive).
 */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const positions: number[] = [];
  let from = 0;
  for (const ch of q) {
    const at = t.indexOf(ch, from);
    if (at < 0) return null;
    positions.push(at);
    from = at + 1;
  }
  // Letters at the start of a word and runs of adjacent letters are what people type; gaps and long names cost.
  let score = 0;
  positions.forEach((at, i) => {
    const startsWord = at === 0 || /[^\p{L}\p{N}]/u.test(t[at - 1] ?? "");
    if (startsWord) score += 8;
    if (i > 0) {
      const gap = at - (positions[i - 1] ?? 0) - 1;
      score += gap === 0 ? 5 : -Math.min(gap, 6) * 0.5;
    }
  });
  if (t.startsWith(q)) score += 12;
  if (t === q) score += 20;
  return score - t.length * 0.05;
}

/** Linear units by dimension: [names, size in the dimension's base unit, symbol]. */
const UNITS: Record<string, [string[], number, string][]> = {
  length: [
    [["mm", "millimeter", "millimeters"], 0.001, "mm"],
    [["cm", "centimeter", "centimeters"], 0.01, "cm"],
    [["m", "meter", "meters", "metre", "metres"], 1, "m"],
    [["km", "kilometer", "kilometers"], 1000, "km"],
    [["in", "inch", "inches"], 0.0254, "in"],
    [["ft", "foot", "feet"], 0.3048, "ft"],
    [["yd", "yard", "yards"], 0.9144, "yd"],
    [["mi", "mile", "miles"], 1609.344, "mi"],
  ],
  mass: [
    [["g", "gram", "grams"], 0.001, "g"],
    [["kg", "kilo", "kilos", "kilogram", "kilograms"], 1, "kg"],
    [["oz", "ounce", "ounces"], 0.028349523125, "oz"],
    [["lb", "lbs", "pound", "pounds"], 0.45359237, "lb"],
  ],
  volume: [
    [["ml", "milliliter", "milliliters"], 0.001, "mL"],
    [["l", "liter", "liters", "litre", "litres"], 1, "L"],
    [["cup", "cups"], 0.2365882365, "cups"],
    [["gal", "gallon", "gallons"], 3.785411784, "gal"],
  ],
  speed: [
    [["kmh", "km/h", "kph"], 1 / 3.6, "km/h"],
    [["mph", "mi/h"], 0.44704, "mph"],
    [["m/s", "mps"], 1, "m/s"],
    [["knot", "knots", "kn"], 0.514444, "kn"],
  ],
  data: [
    [["kb"], 1e3, "KB"],
    [["mb"], 1e6, "MB"],
    [["gb"], 1e9, "GB"],
    [["tb"], 1e12, "TB"],
  ],
};

/** What "10 km" on its own is converted to. */
const COUNTERPART: Record<string, string> = {
  mm: "in",
  cm: "in",
  m: "ft",
  km: "mi",
  in: "cm",
  ft: "m",
  yd: "m",
  mi: "km",
  g: "oz",
  kg: "lb",
  oz: "g",
  lb: "kg",
  mL: "cups",
  L: "gal",
  cups: "mL",
  gal: "L",
  "km/h": "mph",
  mph: "km/h",
  "m/s": "km/h",
  kn: "km/h",
  KB: "MB",
  MB: "GB",
  GB: "MB",
  TB: "GB",
};

const TEMPERATURES: Record<string, string> = { c: "°C", celsius: "°C", f: "°F", fahrenheit: "°F", k: "K", kelvin: "K" };

const tidy = (n: number) => Number(n.toPrecision(6)).toString();

/** Spotlight's unit conversion: "10 km in miles", "72f to c", or just "5 kg". Null when it is not one. */
export function convert(query: string): { from: string; to: string } | null {
  const match = /^(-?\d+(?:[.,]\d+)?)\s*(?:°\s*)?([a-z/]+)(?:\s+(?:in|to|as)\s+(?:°\s*)?([a-z/]+))?$/.exec(
    query.trim().toLowerCase(),
  );
  if (!match) return null;
  const amount = Number((match[1] ?? "").replace(",", "."));
  const [, , source = "", target] = match;

  const t1 = TEMPERATURES[source];
  if (t1) {
    const t2 = target ? TEMPERATURES[target] : t1 === "°C" ? "°F" : "°C";
    if (!t2 || t2 === t1) return null;
    const celsius = t1 === "°C" ? amount : t1 === "°F" ? ((amount - 32) * 5) / 9 : amount - 273.15;
    const value = t2 === "°C" ? celsius : t2 === "°F" ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    return { from: `${tidy(amount)} ${t1}`, to: `${tidy(value)} ${t2}` };
  }

  for (const units of Object.values(UNITS)) {
    const from = units.find(([names]) => names.includes(source));
    if (!from) continue;
    const to = units.find(([names, , symbol]) => (target ? names.includes(target) : symbol === COUNTERPART[from[2]]));
    if (!to || to === from) return null;
    return { from: `${tidy(amount)} ${from[2]}`, to: `${tidy((amount * from[1]) / to[1])} ${to[2]}` };
  }
  return null;
}
