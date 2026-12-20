/**
 * A small TeX-like math typesetter that produces positioned glyph outlines.
 *
 * Supported inside `$...$`: letters (set in math italic), digits, sub/superscripts
 * with `_` and `^`, `{}` grouping, Greek letters, the operators and relations
 * in `SYMBOLS`, `\mathrm{}` / `\text{}` / `\mathbf{}`, limits under big
 * operators, `\frac{a}{b}` fractions, `\binom{n}{k}`, `\sqrt{}` and `\sqrt[n]{}`,
 * `\bar{}`, `\rightleftharpoons`, `\ce{H2O}`, the accents `\hat \tilde \dot \ddot \vec \grave` and the spaces
 * `\,` `\;` `\quad`. This is not TeX: no matrices or `\acute`/`\check`/`\breve`.
 */
import * as mg from "../data/math_glyphs.js";
import { ValueError } from "../errors.js";
import { chr, isAlpha, isAscii, isDigit, isSpace, ord, pyReprStr } from "./pystr.js";

export const EM = mg.UNITS_PER_EM;
const SCRIPT_SCALE = mg.SCRIPT_PERCENT / 100.0;
const AXIS = mg.AXIS_HEIGHT / EM;
const SUB_DROP = mg.SUBSCRIPT_SHIFT_DOWN / EM;
const SUP_RISE = mg.SUPERSCRIPT_SHIFT_UP / EM;

const THIN = 3 / 18;
const MEDIUM = 4 / 18;
const THICK = 5 / 18;
const BIG_OP_SCALE = 1.25;

const ORD = "ord";
const BIN = "bin";
const REL = "rel";
const OPEN = "open";
const CLOSE = "close";
const PUNCT = "punct";
const OP = "op";

/** Python `max(a, b)`: keeps `a` unless `b` is strictly larger (matters for -0.0). */
function pmax(a: number, b: number): number {
  return b > a ? b : a;
}

const GREEK_LOWER = (
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron " +
  "pi rho varsigma sigma tau upsilon phi chi psi omega"
).split(" ");
const GREEK_UPPER: ReadonlyArray<[string, number]> = [
  ["Gamma", 0x393], ["Delta", 0x394], ["Theta", 0x398], ["Lambda", 0x39b], ["Xi", 0x39e],
  ["Pi", 0x3a0], ["Sigma", 0x3a3], ["Upsilon", 0x3a5], ["Phi", 0x3a6], ["Psi", 0x3a8], ["Omega", 0x3a9],
];

/** command -> (codepoint, class) */
export const SYMBOLS: ReadonlyMap<string, readonly [number, string]> = new Map<string, readonly [number, string]>([
  ...GREEK_LOWER.map((name, i): [string, [number, string]] => [name, [0x1d6fc + i, ORD]]),
  ...GREEK_UPPER.map(([name, cp]): [string, [number, string]] => [name, [cp, ORD]]),
  ["partial", [0x1d715, ORD]], ["varepsilon", [0x1d716, ORD]], ["vartheta", [0x1d717, ORD]],
  ["varphi", [0x1d719, ORD]], ["varrho", [0x1d71a, ORD]], ["varpi", [0x1d71b, ORD]],
  ["forall", [0x2200, ORD]], ["exists", [0x2203, ORD]], ["nexists", [0x2204, ORD]],
  ["emptyset", [0x2205, ORD]], ["nabla", [0x2207, ORD]], ["infty", [0x221e, ORD]],
  ["ell", [0x2113, ORD]], ["hbar", [0x210f, ORD]], ["top", [0x22a4, ORD]], ["bot", [0x22a5, ORD]],
  ["neg", [0xac, ORD]], ["lnot", [0xac, ORD]], ["angle", [0x2220, ORD]], ["prime", [0x2032, ORD]],
  ["ldots", [0x2026, ORD]], ["dots", [0x2026, ORD]], ["cdots", [0x22ef, ORD]], ["vdots", [0x22ee, ORD]],
  ["mathbbR", [0x211d, ORD]], ["mathbbN", [0x2115, ORD]], ["mathbbZ", [0x2124, ORD]],
  ["mathbbQ", [0x211a, ORD]], ["mathbbC", [0x2102, ORD]],
  ["pm", [0xb1, BIN]], ["mp", [0x2213, BIN]], ["times", [0xd7, BIN]], ["div", [0xf7, BIN]],
  ["cdot", [0x22c5, BIN]], ["ast", [0x2217, BIN]], ["circ", [0x2218, BIN]], ["bullet", [0x2219, BIN]],
  ["land", [0x2227, BIN]], ["wedge", [0x2227, BIN]], ["lor", [0x2228, BIN]], ["vee", [0x2228, BIN]],
  ["cap", [0x2229, BIN]], ["cup", [0x222a, BIN]], ["setminus", [0x2216, BIN]],
  ["oplus", [0x2295, BIN]], ["ominus", [0x2296, BIN]], ["otimes", [0x2297, BIN]], ["odot", [0x2299, BIN]],
  ["sqcap", [0x2293, BIN]], ["sqcup", [0x2294, BIN]], ["uplus", [0x228e, BIN]], ["diamond", [0x22c4, BIN]],
  ["leq", [0x2264, REL]], ["le", [0x2264, REL]], ["geq", [0x2265, REL]], ["ge", [0x2265, REL]],
  ["neq", [0x2260, REL]], ["ne", [0x2260, REL]], ["equiv", [0x2261, REL]], ["approx", [0x2248, REL]],
  ["sim", [0x223c, REL]], ["simeq", [0x2243, REL]], ["cong", [0x2245, REL]], ["propto", [0x221d, REL]],
  ["ll", [0x226a, REL]], ["gg", [0x226b, REL]], ["prec", [0x227a, REL]], ["succ", [0x227b, REL]],
  ["preceq", [0x227c, REL]], ["succeq", [0x227d, REL]], ["triangleq", [0x225c, REL]],
  ["coloneqq", [0x2254, REL]], ["in", [0x2208, REL]], ["notin", [0x2209, REL]], ["ni", [0x220b, REL]],
  ["subset", [0x2282, REL]], ["supset", [0x2283, REL]], ["subseteq", [0x2286, REL]],
  ["supseteq", [0x2287, REL]], ["subsetneq", [0x228a, REL]], ["supsetneq", [0x228b, REL]],
  ["sqsubseteq", [0x2291, REL]], ["sqsupseteq", [0x2292, REL]],
  ["mid", [0x2223, REL]], ["parallel", [0x2225, REL]], ["perp", [0x27c2, REL]],
  ["vdash", [0x22a2, REL]], ["dashv", [0x22a3, REL]], ["models", [0x22a8, REL]],
  ["to", [0x2192, REL]], ["rightarrow", [0x2192, REL]], ["leftarrow", [0x2190, REL]],
  ["gets", [0x2190, REL]], ["leftrightarrow", [0x2194, REL]], ["uparrow", [0x2191, REL]],
  ["downarrow", [0x2193, REL]], ["mapsto", [0x21a6, REL]], ["Rightarrow", [0x21d2, REL]],
  ["Leftarrow", [0x21d0, REL]], ["Leftrightarrow", [0x21d4, REL]], ["implies", [0x27f9, REL]],
  ["iff", [0x27fa, REL]], ["longrightarrow", [0x27f6, REL]], ["longleftarrow", [0x27f5, REL]],
  ["leadsto", [0x21dd, REL]], ["rightsquigarrow", [0x21dd, REL]], ["rightwavearrow", [0x219d, REL]],
  ["sum", [0x2211, OP]], ["prod", [0x220f, OP]], ["coprod", [0x2210, OP]], ["int", [0x222b, OP]],
  ["oint", [0x222e, OP]], ["bigcap", [0x22c2, OP]], ["bigcup", [0x22c3, OP]],
  ["bigwedge", [0x22c0, OP]], ["bigvee", [0x22c1, OP]],
  ["langle", [0x27e8, OPEN]], ["rangle", [0x27e9, CLOSE]], ["lceil", [0x2308, OPEN]],
  ["rceil", [0x2309, CLOSE]], ["lfloor", [0x230a, OPEN]], ["rfloor", [0x230b, CLOSE]],
  ["lbrace", [0x7b, OPEN]], ["rbrace", [0x7d, CLOSE]], ["vert", [0x7c, ORD]], ["Vert", [0x2016, ORD]],
  ["colon", [0x3a, PUNCT]],
]);

/** Function names set upright, e.g. `\min`. */
export const FUNCTIONS: readonly string[] = (
  "min max sup inf lim limsup liminf arg argmin argmax log ln lg exp sin cos tan cot sec csc " +
  "sinh cosh tanh coth arcsin arccos arctan det dim ker hom Pr gcd deg"
).split(" ");

/**
 * Functions that take their sub/superscripts above and below, as in TeX; the rest, such
 * as `\cos^2` and `\sin^{-1}`, set them beside the name.
 */
export const LIMIT_FUNCTIONS: ReadonlySet<string> = new Set(
  "min max sup inf lim limsup liminf argmin argmax det gcd Pr".split(" "),
);

/** accent command -> (codepoint, size as a fraction of the text, copies side by side) */
const ACCENTS: ReadonlyMap<string, readonly [number, number, number]> = new Map([
  ["hat", [0x5e, 0.9, 1]], ["widehat", [0x5e, 1.3, 1]], ["tilde", [0x7e, 0.9, 1]],
  ["widetilde", [0x7e, 1.3, 1]], ["dot", [0x2e, 1.0, 1]], ["ddot", [0x2e, 1.0, 2]],
  ["vec", [0x2192, 0.55, 1]], ["grave", [0x60, 0.9, 1]],
] as Array<[string, [number, number, number]]>);

const SPACES: ReadonlyMap<string, number> = new Map([
  [",", THIN], [":", MEDIUM], [";", THICK], ["!", -THIN], [" ", 0.333], ["quad", 1.0], ["qquad", 2.0],
]);

const CHAR_CLASS: ReadonlyMap<string, string> = new Map([
  ["+", BIN], ["-", BIN], ["*", BIN], ["/", ORD], ["=", REL], ["<", REL], [">", REL], [":", REL],
  [",", PUNCT], [";", PUNCT], ["(", OPEN], ["[", OPEN], [")", CLOSE], ["]", CLOSE], ["|", ORD],
  [".", ORD], ["!", CLOSE], ["?", CLOSE], ["'", ORD],
]);
// dict comprehension: the last symbol with a given code point wins
const UNICODE_CLASS: Map<number, string> = new Map();
for (const [cp, cls] of SYMBOLS.values()) UNICODE_CLASS.set(cp, cls);

/** One outline to draw: codepoint, pen position (px, y down) and font size. */
export class Glyph {
  constructor(
    readonly cp: number,
    readonly x: number,
    readonly y: number,
    readonly size: number,
  ) {}
}

/** A typeset formula: its extent around the baseline and its glyphs. */
export class MathBox {
  constructor(
    readonly width: number,
    /** above the baseline */
    readonly height: number,
    /** below the baseline */
    readonly depth: number,
    readonly glyphs: readonly Glyph[],
  ) {}

  /** Return a copy with glyphs moved by (dx, dy) px; the baseline shift adjusts height and depth. */
  shifted(dx: number, dy: number): MathBox {
    return new MathBox(
      this.width,
      this.height - dy,
      this.depth + dy,
      this.glyphs.map((g) => new Glyph(g.cp, g.x + dx, g.y + dy, g.size)),
    );
  }
}

/** The formula uses something this typesetter does not support. */
export class MathError extends ValueError {
  override name = "MathError";
}

// --- parsing -----------------------------------------------------------------

interface NodeInit {
  kind: string;
  cls?: string;
  cp?: number;
  children?: Node[] | null;
  text?: string;
  bold?: boolean;
  width?: number;
  base?: Node | null;
  sub?: Node | null;
  sup?: Node | null;
  limits?: boolean;
  force?: boolean | null;
}

class Node {
  kind: string; // sym | group | text | space | script
  cls: string;
  cp: number;
  children: Node[] | null;
  text: string;
  bold: boolean;
  width: number;
  base: Node | null;
  sub: Node | null;
  sup: Node | null;
  limits: boolean;
  force: boolean | null;
  constructor(i: NodeInit) {
    this.kind = i.kind;
    this.cls = i.cls ?? ORD;
    this.cp = i.cp ?? 0;
    this.children = i.children ?? null;
    this.text = i.text ?? "";
    this.bold = i.bold ?? false;
    this.width = i.width ?? 0.0;
    this.base = i.base ?? null;
    this.sub = i.sub ?? null;
    this.sup = i.sup ?? null;
    this.limits = i.limits ?? false;
    this.force = i.force === undefined ? null : i.force;
  }
}

function mathItalic(ch: string): number {
  if (ch === "h") return 0x210e;
  if ("A" <= ch && ch <= "Z") return 0x1d434 + ord(ch) - 65;
  return 0x1d44e + ord(ch) - 97;
}

function mathBold(ch: string): number {
  if ("A" <= ch && ch <= "Z") return 0x1d400 + ord(ch) - 65;
  if ("a" <= ch && ch <= "z") return 0x1d41a + ord(ch) - 97;
  return ord(ch);
}

class Parser {
  readonly src: string;
  /** code points of `src`: Python indexes strings by code point */
  private readonly cps: string[];
  private i = 0;

  constructor(src: string) {
    this.src = src;
    this.cps = Array.from(src);
  }

  parse(): Node[] {
    const nodes = this.sequence(true);
    if (this.i < this.cps.length) {
      throw new MathError(`unexpected '}' at position ${this.i} in $${this.src}$`);
    }
    return nodes;
  }

  private sequence(top = false): Node[] {
    const out: Node[] = [];
    while (this.i < this.cps.length) {
      const ch = this.cps[this.i]!;
      if (ch === "}") {
        if (top) break;
        return out;
      }
      if (ch === "_" || ch === "^") {
        this.i += 1;
        const arg = this.atom();
        if (arg === null) throw new MathError(`missing argument after '${ch}' in $${this.src}$`);
        let base: Node;
        if (out.length > 0 && out[out.length - 1]!.kind !== "space") base = out.pop()!;
        else base = new Node({ kind: "group", children: [] });
        if (base.kind !== "script") {
          const limits = base.force !== null ? base.force : base.cls === OP;
          base = new Node({ kind: "script", cls: base.cls, base, limits });
        }
        if (ch === "_") base.sub = arg;
        else base.sup = arg;
        out.push(base);
        continue;
      }
      const node = this.atom();
      if (node === null) continue;
      if (node.kind === "space" && (node.text === "limits" || node.text === "nolimits")) {
        if (out.length > 0) out[out.length - 1]!.force = node.text === "limits";
        continue;
      }
      out.push(node);
    }
    return out;
  }

  private atom(): Node | null {
    while (this.i < this.cps.length && isSpace(this.cps[this.i]!)) this.i += 1;
    if (this.i >= this.cps.length) return null;
    const ch = this.cps[this.i]!;
    if (ch === "{") {
      this.i += 1;
      const children = this.sequence();
      if (this.i >= this.cps.length || this.cps[this.i] !== "}") {
        throw new MathError(`unbalanced '{' in $${this.src}$`);
      }
      this.i += 1;
      return new Node({ kind: "group", children });
    }
    if (ch === "\\") return this.command();
    this.i += 1;
    if (ch === "~") return new Node({ kind: "space", width: 0.333 });
    if (isAscii(ch) && isAlpha(ch)) return new Node({ kind: "sym", cp: mathItalic(ch) });
    if (ch === "-") return new Node({ kind: "sym", cls: BIN, cp: 0x2212 });
    if (ch === "'") return new Node({ kind: "sym", cp: 0x2032 });
    const cp = ord(ch);
    if (0x3b1 <= cp && cp <= 0x3c9) return new Node({ kind: "sym", cp: 0x1d6fc + cp - 0x3b1 });
    return new Node({ kind: "sym", cls: CHAR_CLASS.get(ch) ?? UNICODE_CLASS.get(cp) ?? ORD, cp });
  }

  private command(): Node {
    this.i += 1;
    if (this.i >= this.cps.length) throw new MathError(`dangling backslash in $${this.src}$`);
    const ch = this.cps[this.i]!;
    if (!isAlpha(ch)) {
      this.i += 1;
      const sp = SPACES.get(ch);
      if (sp !== undefined) return new Node({ kind: "space", width: sp });
      if (ch === "{" || ch === "}") return new Node({ kind: "sym", cls: ch === "{" ? OPEN : CLOSE, cp: ord(ch) });
      if (ch === "|") return new Node({ kind: "sym", cp: 0x2016 });
      return new Node({ kind: "sym", cp: ord(ch) });
    }
    let j = this.i;
    while (j < this.cps.length && isAlpha(this.cps[j]!)) j += 1;
    const name = this.cps.slice(this.i, j).join("");
    this.i = j;
    if (name === "quad" || name === "qquad") return new Node({ kind: "space", width: SPACES.get(name)! });
    if (["mathrm", "text", "textrm", "operatorname", "mathbf", "textbf", "mathit"].includes(name)) {
      const body = this.bracedText(name);
      if (name === "mathit") {
        return new Node({
          kind: "group",
          children: Array.from(body).map((c) =>
            isAlpha(c) && isAscii(c) ? new Node({ kind: "sym", cp: mathItalic(c) }) : new Node({ kind: "sym", cp: ord(c) }),
          ),
        });
      }
      return new Node({
        kind: "text", text: body, bold: name === "mathbf" || name === "textbf",
        cls: name === "operatorname" ? OP : ORD,
      });
    }
    if (name === "mathbb") {
      const body = this.bracedText(name);
      const key = `mathbb${body}`;
      const sym = SYMBOLS.get(key);
      if (sym === undefined) throw new MathError(`\\mathbb{${body}} is not available`);
      return new Node({ kind: "sym", cp: sym[0] });
    }
    if (name === "limits" || name === "nolimits") return new Node({ kind: "space", width: 0.0, text: name });
    if (["left", "right", "displaystyle", "textstyle"].includes(name)) return new Node({ kind: "space", width: 0.0 });
    if (FUNCTIONS.includes(name)) {
      return new Node({ kind: "text", text: name, cls: OP, force: LIMIT_FUNCTIONS.has(name) ? null : false });
    }
    if (name === "rightleftharpoons" || name === "rightleftarrows") return new Node({ kind: "equil", cls: REL });
    if (name === "ce") {
      const body = this.bracedText(name);
      return new Node({ kind: "group", children: new Parser(ceToTex(body)).parse() });
    }
    if (name === "bar" || name === "overline") {
      const arg = this.atom();
      if (arg === null) throw new MathError(`\\${name} needs an argument in $${this.src}$`);
      return new Node({ kind: "overline", children: [arg] });
    }
    if (name === "frac" || name === "dfrac" || name === "tfrac") {
      const num = this.atom();
      const den = this.atom();
      if (num === null || den === null) throw new MathError(`\\${name} needs two arguments in $${this.src}$`);
      return new Node({ kind: "frac", children: [num, den] });
    }
    if (name === "binom") {
      const top = this.atom();
      const bottom = this.atom();
      if (top === null || bottom === null) throw new MathError(`\\binom needs two arguments in $${this.src}$`);
      return new Node({ kind: "binom", children: [top, bottom] });
    }
    if (ACCENTS.has(name)) {
      const arg = this.atom();
      if (arg === null) throw new MathError(`\\${name} needs an argument in $${this.src}$`);
      return new Node({ kind: "accent", text: name, children: [arg] });
    }
    if (name === "sqrt") {
      this.skipSpace();
      let index: Node | null = null;
      if (this.i < this.cps.length && this.cps[this.i] === "[") {
        const end = this.cps.indexOf("]", this.i);
        if (end < 0) throw new MathError(`unbalanced '[' in $${this.src}$`);
        index = new Node({ kind: "group", children: new Parser(this.cps.slice(this.i + 1, end).join("")).parse() });
        this.i = end + 1;
      }
      const arg = this.atom();
      if (arg === null) throw new MathError(`\\sqrt needs an argument in $${this.src}$`);
      return new Node({ kind: "sqrt", children: [arg], sub: index });
    }
    const sym = SYMBOLS.get(name);
    if (sym !== undefined) return new Node({ kind: "sym", cls: sym[1], cp: sym[0] });
    throw new MathError(`unsupported command \\${name} in $${this.src}$`);
  }

  private skipSpace(): void {
    while (this.i < this.cps.length && isSpace(this.cps[this.i]!)) this.i += 1;
  }

  private bracedText(name: string): string {
    if (this.i >= this.cps.length || this.cps[this.i] !== "{") {
      throw new MathError(`\\${name} needs a {...} argument in $${this.src}$`);
    }
    let depth = 0;
    let j = this.i;
    while (j < this.cps.length) {
      if (this.cps[j] === "{") depth += 1;
      else if (this.cps[j] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
      j += 1;
    }
    if (depth !== 0) throw new MathError(`unbalanced '{' in $${this.src}$`);
    const body = this.cps.slice(this.i + 1, j).join("");
    this.i = j + 1;
    return body.split("\\_").join("_").split("\\ ").join(" ");
  }
}

// --- layout ------------------------------------------------------------------

/** True if the bundled math font has an outline for code point `cp`. */
export function glyphAvailable(cp: number): boolean {
  return mg.GLYPHS.has(cp);
}

function glyphData(cp: number): mg.MathGlyph {
  const d = mg.GLYPHS.get(cp);
  if (d === undefined) throw new Error(`KeyError: ${cp}`);
  return d;
}

function glyphBox(cp: number, size: number): MathBox {
  const data = mg.GLYPHS.get(cp);
  if (data === undefined) throw new MathError(`no outline for U+${cp.toString(16).toUpperCase().padStart(4, "0")} (${pyReprStr(chr(cp))})`);
  const s = size / EM;
  return new MathBox(
    data.advance * s,
    Math.max(data.ymax, 0) * s,
    Math.max(-data.ymin, 0) * s,
    [new Glyph(cp, 0.0, 0.0, size)],
  );
}

function hcat(boxes: readonly MathBox[]): MathBox {
  let x = 0.0;
  const glyphs: Glyph[] = [];
  let height = 0;
  let depth = 0;
  for (const b of boxes) {
    for (const g of b.glyphs) glyphs.push(new Glyph(g.cp, g.x + x, g.y, g.size));
    x += b.width;
    height = pmax(height, b.height);
    depth = pmax(depth, b.depth);
  }
  return new MathBox(x, height, depth, glyphs);
}

function space(width: number): MathBox {
  return new MathBox(width, 0.0, 0.0, []);
}

/** Space, in em, TeX puts between two adjacent atom classes. */
function gap(left: string, right: string): number {
  if (left === BIN || right === BIN) {
    if (((left === ORD || left === CLOSE) && right === BIN) ||
        (left === BIN && (right === ORD || right === OPEN || right === OP))) return MEDIUM;
    return 0.0;
  }
  if (left === REL || right === REL) {
    return left === right || OPEN === left || right === CLOSE || right === PUNCT ? 0.0 : THICK;
  }
  if (left === PUNCT) return THIN;
  if (left === OP || right === OP) {
    if ((left === OP && (right === ORD || right === OP)) ||
        ((left === ORD || left === CLOSE) && right === OP)) return THIN;
  }
  return 0.0;
}

function layoutSeq(nodes: readonly Node[], size: number, level: number): MathBox {
  // Decide which binary operators are really unary (start, or after an operator).
  const classes: string[] = [];
  let prev: string | null = null;
  for (const n of nodes) {
    if (n.kind === "space") {
      classes.push("space");
      continue;
    }
    let cls = n.cls;
    if (cls === BIN && (prev === null || prev === BIN || prev === REL || prev === OPEN || prev === PUNCT || prev === OP)) {
      cls = ORD;
    }
    classes.push(cls);
    prev = cls;
  }
  const boxes: MathBox[] = [];
  let prevCls: string | null = null;
  for (let k = 0; k < nodes.length; k++) {
    const node = nodes[k]!;
    const cls = classes[k]!;
    if (cls === "space") {
      boxes.push(space(node.width * size));
      continue;
    }
    if (prevCls !== null && level === 0) boxes.push(space(gap(prevCls, cls) * size));
    boxes.push(layout(node, size, level));
    prevCls = cls;
  }
  return hcat(boxes);
}

function layout(node: Node, size: number, level: number): MathBox {
  if (node.kind === "sym") {
    if (node.cls === OP) {
      const big = size * BIG_OP_SCALE;
      const box = glyphBox(node.cp, big);
      // Centre the enlarged operator on the math axis.
      const centre = (box.height - box.depth) / 2.0;
      return box.shifted(0.0, centre - AXIS * size);
    }
    return glyphBox(node.cp, size);
  }
  if (node.kind === "group") return layoutSeq(node.children ?? [], size, level);
  if (node.kind === "text") {
    return hcat(
      Array.from(node.text).map((c) =>
        c !== " " ? glyphBox(node.bold ? mathBold(c) : ord(c), size) : space(0.25 * size),
      ),
    );
  }
  if (node.kind === "space") return space(node.width * size);
  if (node.kind === "script") return layoutScript(node, size, level);
  if (node.kind === "overline") {
    const body = layoutSeq(node.children ?? [], size, level);
    return overbar(body, size, 0.12 * size);
  }
  if (node.kind === "frac") return fraction(node, size, level);
  if (node.kind === "sqrt") {
    const radical = makeRadical(layoutSeq(node.children ?? [], size, level), size);
    if (node.sub === null) return radical;
    return withIndex(radical, layout(node.sub, size * 0.55, level + 1), size);
  }
  if (node.kind === "binom") return binomial(node, size, level);
  if (node.kind === "accent") return accent(node, size, level);
  if (node.kind === "equil") return equilibrium(size);
  throw new MathError(`cannot lay out ${node.kind}`);
}

// The minus sign: advance 720, ink from x=62 to 658 and y=225 to 293 (font units).
const BAR_INK_X0 = 62.0;
const BAR_INK_X1 = 658.0;
const BAR_YMIN = glyphData(0x2212).ymin;
const BAR_YMAX = glyphData(0x2212).ymax;

/**
 * Glyphs of a horizontal rule `width` px wide, its centre `yCentre` px above the baseline.
 *
 * The outlines carry no rule, so it is the minus glyph, sized to the stroke
 * `thickness` and repeated, overlapping at the ends, to span the width.
 */
function bar(width: number, yCentre: number, thickness: number): Glyph[] {
  const size = (thickness * EM) / (BAR_YMAX - BAR_YMIN);
  const ink = ((BAR_INK_X1 - BAR_INK_X0) / EM) * size;
  const lead = (BAR_INK_X0 / EM) * size;
  const n = Math.max(1, Math.ceil(width / ink - 1e-9));
  const step = n > 1 ? (width - ink) / (n - 1) : 0.0;
  const mid = (((BAR_YMIN + BAR_YMAX) / 2.0) / EM) * size;
  if (n === 1) {
    // shorter than one tile: stretch is not possible, so centre it
    return [new Glyph(0x2212, (width - ink) / 2.0 - lead, -(yCentre - mid), size)];
  }
  const out: Glyph[] = [];
  for (let i = 0; i < n; i++) out.push(new Glyph(0x2212, i * step - lead, -(yCentre - mid), size));
  return out;
}

function overbar(body: MathBox, size: number, gapPx: number): MathBox {
  const thickness = 0.045 * size;
  const y = body.height + gapPx;
  const b = bar(body.width, y, thickness);
  return new MathBox(body.width, y + thickness, body.depth, [...body.glyphs, ...b]);
}

/** `num` over `den` about a rule on the math axis; nested fractions shrink. */
function fraction(node: Node, size: number, level: number): MathBox {
  const kids = node.children!;
  const fSize = size * 0.85;
  const num = layout(kids[0]!, fSize, level);
  const den = layout(kids[1]!, fSize, level);
  const thickness = 0.045 * size;
  const gp = 0.12 * size;
  const pad = 0.08 * size;
  const width = pmax(num.width, den.width) + 2 * pad;
  const axis = AXIS * size;
  const up = axis + thickness / 2.0 + gp + num.depth;
  const down = thickness / 2.0 + gp + den.height - axis;
  const parts = [num.shifted((width - num.width) / 2.0, -up), den.shifted((width - den.width) / 2.0, down)];
  const glyphs = [...bar(width, axis, thickness), ...parts.flatMap((p) => p.glyphs)];
  return new MathBox(width, up + num.height, down + den.depth, glyphs);
}

/** A radical sign over `body`, its bar joined to the sign's top. */
function makeRadical(body: MathBox, size: number): MathBox {
  const radCp = 0x221a;
  const { advance: adv, ymin, ymax } = glyphData(radCp);
  const need = body.height + body.depth + 0.2 * size;
  const rsize = pmax(size, need / ((ymax - ymin) / EM));
  const s = rsize / EM;
  const sign = new MathBox(adv * s, ymax * s, -ymin * s, [new Glyph(radCp, 0.0, 0.0, rsize)]);
  // Put the body on the sign's baseline-relative position, then the bar at the sign's top.
  const thickness = 0.045 * size;
  const top = ymax * s - thickness / 2.0;
  const pad = 0.08 * size;
  const inner = new MathBox(
    body.width + 2 * pad, body.height, body.depth,
    body.glyphs.map((g) => new Glyph(g.cp, g.x + pad, g.y, g.size)),
  );
  const b = bar(inner.width, top, thickness);
  const shift = sign.width - 0.02 * size;
  const glyphs = [...sign.glyphs, ...[...inner.glyphs, ...b].map((g) => new Glyph(g.cp, g.x + shift, g.y, g.size))];
  return new MathBox(shift + inner.width, ymax * s, pmax(-ymin * s, body.depth), glyphs);
}

/** Tuck `index` into the crook of `radical`, raised to about 60% of its height. */
function withIndex(radical: MathBox, index: MathBox, size: number): MathBox {
  const kern = pmax(0.0, index.width - 0.15 * size); // the sign's lead-in takes the rest
  const rise = 0.55 * (radical.height + radical.depth) - radical.depth;
  const lifted = index.shifted(0.0, -pmax(rise, index.depth));
  const body = radical.shifted(kern, 0.0);
  const glyphs = [...lifted.glyphs, ...body.glyphs];
  return new MathBox(kern + radical.width, pmax(radical.height, lifted.height), radical.depth, glyphs);
}

/** `top` over `bottom` with no rule, between parentheses sized to the stack. */
function binomial(node: Node, size: number, level: number): MathBox {
  const kids = node.children!;
  const fSize = size * 0.85;
  const top = layout(kids[0]!, fSize, level);
  const bottom = layout(kids[1]!, fSize, level);
  const gp = 0.1 * size;
  const pad = 0.06 * size;
  const width = pmax(top.width, bottom.width);
  const axis = AXIS * size;
  const up = axis + gp / 2.0 + top.depth;
  const down = gp / 2.0 + bottom.height - axis;
  const parts = [top.shifted((width - top.width) / 2.0, -up), bottom.shifted((width - bottom.width) / 2.0, down)];
  const stack = new MathBox(width, up + top.height, down + bottom.depth, parts.flatMap((p) => p.glyphs));
  const paren0 = glyphData(0x28);
  const psize = pmax(size, (stack.height + stack.depth) / ((paren0.ymax - paren0.ymin) / EM));

  const paren = (cp: number): MathBox => {
    const box = glyphBox(cp, psize);
    return box.shifted(0.0, (box.height - box.depth) / 2.0 - axis);
  };

  return hcat([paren(0x28), space(pad), stack, space(pad), paren(0x29)]);
}

/**
 * An equilibrium sign: a right arrow stacked over a left arrow.
 *
 * The outline set has no half-arrow harpoons (U+21CC), so the two full arrows
 * of the `\rightleftarrows` style are used instead.
 */
function equilibrium(size: number): MathBox {
  const aSize = size * 0.9;
  const right = glyphBox(0x2192, aSize);
  const left = glyphBox(0x2190, aSize);
  const off = 0.11 * size;
  const parts = [right.shifted(0.0, -off), left.shifted(0.0, off)];
  const dys = [off, -off];
  const dys2 = [-off, off];
  return new MathBox(
    right.width,
    pmax(parts[0]!.height + dys[0]!, parts[1]!.height + dys[1]!),
    pmax(parts[0]!.depth + dys2[0]!, parts[1]!.depth + dys2[1]!),
    parts.flatMap((p) => p.glyphs),
  );
}

/**
 * Translate `\ce` chemical-formula text into ordinary math source.
 *
 * Letter runs are set upright; digits after a letter, `)` or `]` become
 * subscripts; `+`/`-` glued to a species and ending it become charges;
 * `^` takes a charge or exponent run (`SO4^2-`); `->` and `<=>` become
 * arrows. A spaced `+` stays a binary plus.
 */
function ceToTex(bodyStr: string): string {
  const body = Array.from(bodyStr);
  const out: string[] = [];
  let i = 0;
  const n = body.length;
  const starts = (lit: string, at: number): boolean => body.slice(at, at + lit.length).join("") === lit;
  while (i < n) {
    const ch = body[i]!;
    if (isAscii(ch) && isAlpha(ch)) {
      let j = i;
      while (j < n && isAscii(body[j]!) && isAlpha(body[j]!)) j++;
      out.push("\\mathrm{" + body.slice(i, j).join("") + "}");
      i = j;
    } else if (isDigit(ch)) {
      let j = i;
      while (j < n && isDigit(body[j]!)) j++;
      const prev = i > 0 ? body[i - 1]! : " ";
      const run = body.slice(i, j).join("");
      out.push(isAlpha(prev) || prev === ")" || prev === "]" ? "_{" + run + "}" : run);
      i = j;
    } else if ((ch === "+" || ch === "-") && i > 0 && body[i - 1] !== " " && body[i - 1] !== "(" &&
               (i + 1 === n || body[i + 1] === " " || body[i + 1] === ")" || body[i + 1] === "]")) {
      out.push("^{" + ch + "}");
      i += 1;
    } else if (ch === "^") {
      let j = i + 1;
      if (j < n && body[j] === "{") {
        const end = body.indexOf("}", j);
        j = end < 0 ? n : end + 1;
        out.push("^" + body.slice(i + 1, j).join(""));
      } else {
        while (j < n && (isDigit(body[j]!) || body[j] === "+" || body[j] === "-")) j++;
        out.push("^{" + body.slice(i + 1, j).join("") + "}");
      }
      i = j;
    } else if (starts("<=>", i)) {
      out.push("\\rightleftharpoons ");
      i += 3;
    } else if (starts("->", i)) {
      out.push("\\rightarrow ");
      i += 2;
    } else {
      out.push(ch);
      i += 1;
    }
  }
  return out.join("");
}

/** A mark centred over its argument, its ink just clear of the argument's top. */
function accent(node: Node, size: number, level: number): MathBox {
  const [cp, scale, copies] = ACCENTS.get(node.text)!;
  const body = layoutSeq(node.children!, size, level);
  const { advance: adv, ymin, ymax } = glyphData(cp);
  const aSize = size * scale;
  const s = aSize / EM;
  const spacing = 0.22 * size;
  const markW = adv * s + (copies - 1) * spacing;
  const width = pmax(body.width, markW);
  const gp = 0.05 * size;
  const yUp = body.height + gp - ymin * s; // pen position above the baseline
  const x0 = (width - markW) / 2.0;
  const marks: Glyph[] = [];
  for (let i = 0; i < copies; i++) marks.push(new Glyph(cp, x0 + i * spacing, -yUp, aSize));
  const dx = (width - body.width) / 2.0;
  const glyphs = [...body.glyphs.map((g) => new Glyph(g.cp, g.x + dx, g.y, g.size)), ...marks];
  return new MathBox(width, yUp + ymax * s, body.depth, glyphs);
}

function layoutScript(node: Node, size: number, level: number): MathBox {
  const base = layout(node.base!, size, level);
  const sSize = size * (level === 0 ? SCRIPT_SCALE : 0.8);
  const sub = node.sub !== null ? layout(node.sub, sSize, level + 1) : null;
  const sup = node.sup !== null ? layout(node.sup, sSize, level + 1) : null;
  if (node.limits) {
    const width = pmax(pmax(base.width, sub ? sub.width : 0.0), sup ? sup.width : 0.0);
    const parts = [base.shifted((width - base.width) / 2.0, 0.0)];
    let height = base.height;
    let depth = base.depth;
    const gp = 0.12 * size;
    if (sub !== null) {
      const dy = base.depth + gp + sub.height;
      parts.push(sub.shifted((width - sub.width) / 2.0, dy));
      depth = dy + sub.depth;
    }
    if (sup !== null) {
      const dy = -(base.height + gp + sup.depth);
      parts.push(sup.shifted((width - sup.width) / 2.0, dy));
      height = -dy + sup.height;
    }
    return new MathBox(width, height, depth, parts.flatMap((p) => p.glyphs));
  }
  const parts = [base];
  let height = base.height;
  let depth = base.depth;
  const x = base.width + 0.03 * size;
  let width = base.width;
  if (sub !== null) {
    let dy = pmax(SUB_DROP * size, base.depth + 0.08 * size);
    if (sup !== null) dy = pmax(dy, 0.25 * size);
    parts.push(sub.shifted(x, dy));
    depth = pmax(depth, dy + sub.depth);
    width = pmax(width, x + sub.width);
  }
  if (sup !== null) {
    const dy = -pmax(SUP_RISE * size, base.height - 0.3 * size);
    parts.push(sup.shifted(x, dy));
    height = pmax(height, -dy + sup.height);
    width = pmax(width, x + sup.width);
  }
  return new MathBox(width + 0.04 * size, height, depth, parts.flatMap((p) => p.glyphs));
}

/** Typeset the formula `source` (without the `$` delimiters) at `size` px. */
export function typeset(source: string, size: number): MathBox {
  return layoutSeq(new Parser(source).parse(), size, 0);
}

/** SVG path data of a glyph in font units, y axis pointing up. */
export function glyphPath(cp: number): string {
  return glyphData(cp).path;
}

/** Horizontal advance in px of code point `cp` at font `size` px; throws if the glyph is missing. */
export function glyphAdvance(cp: number, size: number): number {
  return (glyphData(cp).advance * size) / EM;
}
