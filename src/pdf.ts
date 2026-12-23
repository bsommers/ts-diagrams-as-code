/**
 * Vector PDF export. Pure TypeScript, no `node:*` imports.
 *
 * The PDF is written from the SVG the renderer produces, so the two cannot drift:
 * `svgToPdf` reads that SVG and draws each element with PDF operators. Only the
 * SVG vocabulary the engine itself writes is understood (`ELEMENTS` and
 * `ATTRIBUTES` below); anything else raises `PDFExportError` instead of being
 * dropped.
 *
 * What is not a one-to-one translation:
 *
 * - Text uses the 14 standard PDF fonts (Helvetica, Times, Courier, Symbol), which
 *   every viewer supplies, so nothing is embedded. Advance widths come from the
 *   bundled metric-compatible tables. A character outside Windows-1252 and the
 *   Symbol font is drawn as `?` and reported with a warning.
 * - A drop shadow (`feDropShadow`) is a Gaussian blur in SVG; here it is a stack
 *   of translucent outlines that follows the same falloff.
 *
 * One SVG px is 0.75 pt (96 px per inch).
 *
 * Compression: streams are deflated through an injectable function
 * (`setPdfDeflate`, or the `deflate` option). `src/pdf_zlib.ts` installs
 * `node:zlib` level 9 (what Python's `zlib.compress(data, 9)` uses). With no
 * deflate function installed, streams are written as stored (uncompressed)
 * deflate blocks, which every viewer reads.
 */
import * as drawing from "./drawing.js";
import { ValueError } from "./errors.js";
import { pyFormatFixed, pyMax, pyMin, pyRound, pySum } from "./py/format.js";
import { pyAtan2, pyCos, pyErf, pyHypot, pyRadians, pySin } from "./py/math.js";
import * as serif from "./data/serif_metrics.js";
import { charWidth as sansCharWidth } from "./text/metrics.js";

export const PX_TO_PT = 0.75;

/** SVG elements the writer draws. */
export const ELEMENTS: ReadonlySet<string> = new Set([
  "svg", "defs", "marker", "filter", "feDropShadow", "g", "path", "rect", "circle",
  "ellipse", "line", "polyline", "polygon", "text", "tspan", "title", "desc",
]);

/** SVG attributes the writer acts on, or knows it may ignore. */
export const ATTRIBUTES: ReadonlySet<string> = new Set([
  // structure
  "id", "class", "viewBox", "width", "height", "transform", "space",
  // geometry
  "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "points", "dy",
  // paint
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin",
  "opacity", "fill-opacity", "stroke-opacity",
  // text
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "textLength",
  "lengthAdjust",
  // markers and filters
  "marker-start", "marker-end", "refX", "refY", "markerWidth", "markerHeight", "orient",
  "filter", "dx", "stdDeviation", "flood-color", "flood-opacity",
]);

const INHERITED = [
  "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin",
  "fill-opacity", "stroke-opacity", "font-family", "font-size", "font-weight", "font-style",
  "text-anchor",
];
const DEFAULTS: Readonly<Record<string, string>> = {
  fill: "#000000", stroke: "none", "stroke-width": "1", "stroke-dasharray": "none",
  "stroke-linecap": "butt", "stroke-linejoin": "miter", "fill-opacity": "1",
  "stroke-opacity": "1", "font-family": "sans-serif", "font-size": "16",
  "font-weight": "400", "font-style": "normal", "text-anchor": "start",
};

const NAMED_COLORS: Readonly<Record<string, readonly [number, number, number]>> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0],
  blue: [0, 0, 255], yellow: [255, 255, 0], orange: [255, 165, 0],
  purple: [128, 0, 128], gray: [128, 128, 128], grey: [128, 128, 128],
  silver: [192, 192, 192], maroon: [128, 0, 0], navy: [0, 0, 128],
  teal: [0, 128, 128], olive: [128, 128, 0], lime: [0, 255, 0],
  aqua: [0, 255, 255], cyan: [0, 255, 255], fuchsia: [255, 0, 255],
  magenta: [255, 0, 255], brown: [165, 42, 42], pink: [255, 192, 203],
};

function codes(s: string): number[] {
  return [...s].map((c) => c.codePointAt(0)!);
}

/** Unicode -> code in the standard Symbol font, for characters Windows-1252 lacks. */
const SYMBOL: ReadonlyMap<number, number> = (() => {
  const m = new Map<number, number>();
  codes("ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ").forEach((c, i) => m.set(c, 0x41 + i));
  codes("αβχδεφγηιϕκλμνοπθρστυϖωξψζ").forEach((c, i) => m.set(c, 0x61 + i));
  const flat: number[] = [
    0x2200, 0x22, 0x2203, 0x24, 0x220b, 0x27, 0x2217, 0x2a, 0x2212, 0x2d, 0x2245, 0x40,
    0x2234, 0x5c, 0x22a5, 0x5e, 0x223c, 0x7e, 0x2032, 0xa2, 0x2264, 0xa3, 0x2044, 0xa4,
    0x221e, 0xa5, 0x2663, 0xa7, 0x2666, 0xa8, 0x2665, 0xa9, 0x2660, 0xaa, 0x2194, 0xab,
    0x2190, 0xac, 0x2191, 0xad, 0x2192, 0xae, 0x2193, 0xaf, 0x2033, 0xb2, 0x2265, 0xb3,
    0x221d, 0xb5, 0x2202, 0xb6, 0x2260, 0xb9, 0x2261, 0xba, 0x2248, 0xbb, 0x21b5, 0xbf,
    0x2135, 0xc0, 0x2111, 0xc1, 0x211c, 0xc2, 0x2118, 0xc3, 0x2297, 0xc4, 0x2295, 0xc5,
    0x2205, 0xc6, 0x2229, 0xc7, 0x222a, 0xc8, 0x2283, 0xc9, 0x2287, 0xca, 0x2284, 0xcb,
    0x2282, 0xcc, 0x2286, 0xcd, 0x2208, 0xce, 0x2209, 0xcf, 0x2220, 0xd0, 0x2207, 0xd1,
    0x220f, 0xd5, 0x221a, 0xd6, 0x22c5, 0xd7, 0x2227, 0xd9, 0x2228, 0xda, 0x21d4, 0xdb,
    0x21d0, 0xdc, 0x21d1, 0xdd, 0x21d2, 0xde, 0x21d3, 0xdf, 0x25ca, 0xe0, 0x2211, 0xe5,
    0x222b, 0xf2,
  ];
  for (let i = 0; i < flat.length; i += 2) m.set(flat[i]!, flat[i + 1]!);
  return m;
})();

/** Windows-1252 bytes 0x80-0x9F as Unicode code points; 0 marks an undefined byte. */
const CP1252_HIGH = [
  0x20ac, 0, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017d, 0,
  0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0, 0x017e, 0x0178,
];
const CP1252_ENCODE: ReadonlyMap<number, number> = (() => {
  const m = new Map<number, number>();
  CP1252_HIGH.forEach((cp, i) => {
    if (cp) m.set(cp, 0x80 + i);
  });
  return m;
})();

/** Python `ch.encode("cp1252")[0]`, or null where Python raises UnicodeEncodeError. */
function cp1252Encode(cp: number): number | null {
  if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) return cp;
  return CP1252_ENCODE.get(cp) ?? null;
}

/** Python `bytes([b]).decode("cp1252")`, or null where Python raises UnicodeDecodeError. */
function cp1252Decode(byte: number): string | null {
  if (byte < 0x80 || byte >= 0xa0) return String.fromCodePoint(byte);
  const cp = CP1252_HIGH[byte - 0x80]!;
  return cp ? String.fromCodePoint(cp) : null;
}

type FontKey = readonly [string, boolean, boolean];

/** (family, bold, italic) -> PostScript name of a standard font. */
const FONT_NAMES: ReadonlyArray<readonly [FontKey, string]> = [
  [["sans", false, false], "Helvetica"], [["sans", true, false], "Helvetica-Bold"],
  [["sans", false, true], "Helvetica-Oblique"], [["sans", true, true], "Helvetica-BoldOblique"],
  [["serif", false, false], "Times-Roman"], [["serif", true, false], "Times-Bold"],
  [["serif", false, true], "Times-Italic"], [["serif", true, true], "Times-BoldItalic"],
  [["mono", false, false], "Courier"], [["mono", true, false], "Courier-Bold"],
  [["mono", false, true], "Courier-Oblique"], [["mono", true, true], "Courier-BoldOblique"],
];
function fontName(key: FontKey): string {
  return FONT_NAMES.find(([k]) => k[0] === key[0] && k[1] === key[1] && k[2] === key[2])![1];
}
function serifTable(bold: boolean, italic: boolean): ReadonlyMap<number, number> {
  if (bold) return italic ? serif.BOLD_ITALIC : serif.BOLD;
  return italic ? serif.ITALIC : serif.REGULAR;
}

/** Shadow rings, as multiples of the blur's standard deviation. */
const SHADOW_RINGS = [0.3, 0.6, 0.95, 1.35, 1.8, 2.4];

type Matrix = readonly [number, number, number, number, number, number];
const IDENTITY: Matrix = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
type RGB = readonly [number, number, number];
type Point = readonly [number, number];

/** The SVG holds something the PDF writer does not draw. */
export class PDFExportError extends ValueError {
  override name = "PDFExportError";
}

/** Deflate (zlib format, RFC 1950) a byte string. */
export type Deflate = (data: Uint8Array) => Uint8Array;

let defaultDeflate: Deflate | null = null;

/** Install the deflate function used for compressed streams (`null` for stored blocks). */
export function setPdfDeflate(fn: Deflate | null): void {
  defaultDeflate = fn;
}

/** Install `fn` only if no deflate function is installed yet. */
export function setDefaultPdfDeflate(fn: Deflate): void {
  defaultDeflate ??= fn;
}

/** Warnings are reported through this function (default: `console.warn`). */
let defaultWarn: ((message: string) => void) | null = null;
export function setPdfWarn(fn: ((message: string) => void) | null): void {
  defaultWarn = fn;
}

// ----------------------------------------------------------------------- helpers

const PY_WS = "\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const WS_RUN = new RegExp(`[${PY_WS}]+`, "g");
const WS_EDGE = new RegExp(`^[${PY_WS}]+|[${PY_WS}]+$`, "g");
/** Python `str.strip()`. */
function pyStrip(s: string): string {
  return s.replace(WS_EDGE, "");
}
/** Python `re.split(r"[\s,]+", s)`. */
function splitWsComma(s: string): string[] {
  return s.split(new RegExp(`[${PY_WS},]+`));
}

/** A number as PDF wants it: no exponent, no trailing zeros. */
function fmt(value: number): string {
  if (!Number.isFinite(value)) throw new PDFExportError(`non-finite number ${pyReprNum(value)}`);
  const text = pyFormatFixed(value, 4).replace(/0+$/, "").replace(/\.+$/, "");
  return text === "" || text === "-0" ? "0" : text;
}
function pyReprNum(v: number): string {
  return Number.isNaN(v) ? "nan" : v > 0 ? "inf" : "-inf";
}

function pyQuote(s: string): string {
  // Python repr() of a str, as used in the error messages.
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === q || ch === "\\") out += "\\" + ch;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (cp < 0x20 || cp === 0x7f) out += "\\x" + cp.toString(16).padStart(2, "0");
    else out += ch;
  }
  return out + q;
}

const FLOAT_RE = /^[+-]?(?:(?:\d+(?:_\d+)*)(?:\.(?:\d+(?:_\d+)*)?)?|\.\d+(?:_\d+)*)(?:[eE][+-]?\d+(?:_\d+)*)?$/;
function pyFloat(text: string): number | null {
  const t = pyStrip(text);
  if (FLOAT_RE.test(t)) return Number(t.replace(/_/g, ""));
  const m = /^([+-]?)(inf|infinity|nan)$/i.exec(t);
  if (m) return m[2]!.toLowerCase() === "nan" ? NaN : m[1] === "-" ? -Infinity : Infinity;
  return null;
}

function num(value: string, what: string): number {
  const stripped = pyStrip(value);
  const v = pyFloat(stripped.endsWith("px") ? stripped.slice(0, -2) : stripped);
  if (v === null) throw new PDFExportError(`cannot read ${what} ${pyQuote(value)}`);
  return v;
}

/** An SVG colour as RGB fractions, or null for `none`. */
function color(value: string): RGB | null {
  const v = pyStrip(value).toLowerCase();
  if (v === "none" || v === "transparent") return null;
  if (/^#[0-9a-f]{6}$/.test(v)) {
    return [parseInt(v.slice(1, 3), 16) / 255.0, parseInt(v.slice(3, 5), 16) / 255.0, parseInt(v.slice(5, 7), 16) / 255.0];
  }
  if (/^#[0-9a-f]{3}$/.test(v)) {
    return [parseInt(v[1]! + v[1]!, 16) / 255.0, parseInt(v[2]! + v[2]!, 16) / 255.0, parseInt(v[3]! + v[3]!, 16) / 255.0];
  }
  const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(v);
  if (m) {
    return [Math.min(parseInt(m[1]!, 10), 255) / 255.0, Math.min(parseInt(m[2]!, 10), 255) / 255.0, Math.min(parseInt(m[3]!, 10), 255) / 255.0];
  }
  const named = Object.hasOwn(NAMED_COLORS, v) ? NAMED_COLORS[v] : undefined;
  if (named) return [named[0] / 255.0, named[1] / 255.0, named[2] / 255.0];
  throw new PDFExportError(`colour ${pyQuote(value)} is not supported in PDF export; use #RRGGBB`);
}

/** The matrix that applies `inner` first, then `outer`. */
function multiply(inner: Matrix, outer: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = inner;
  const [a2, b2, c2, d2, e2, f2] = outer;
  return [
    a1 * a2 + b1 * c2, a1 * b2 + b1 * d2,
    c1 * a2 + d1 * c2, c1 * b2 + d1 * d2,
    e1 * a2 + f1 * c2 + e2, e1 * b2 + f1 * d2 + f2,
  ];
}

function apply(m: Matrix, x: number, y: number): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

const TRANSFORM_SRC = "(\\w+)\\s*\\(([^)]*)\\)";

/** An SVG `transform` attribute as one matrix. */
function parseTransform(value: string): Matrix {
  let result: Matrix = IDENTITY;
  const consumed = pyStrip(value.replace(new RegExp(TRANSFORM_SRC, "g"), "").split(",").join(""));
  if (consumed) throw new PDFExportError(`cannot read transform ${pyQuote(value)}`);
  for (const m of value.matchAll(new RegExp(TRANSFORM_SRC, "g"))) {
    const name = m[1]!;
    const n = splitWsComma(pyStrip(m[2]!))
      .filter((v) => v)
      .map((v) => num(v, "transform"));
    let step: Matrix;
    if (name === "translate" && (n.length === 1 || n.length === 2)) {
      step = [1.0, 0.0, 0.0, 1.0, n[0]!, n.length === 2 ? n[1]! : 0.0];
    } else if (name === "scale" && (n.length === 1 || n.length === 2)) {
      step = [n[0]!, 0.0, 0.0, n.length === 2 ? n[1]! : n[0]!, 0.0, 0.0];
    } else if (name === "rotate" && (n.length === 1 || n.length === 3)) {
      const c = pyCos(pyRadians(n[0]!));
      const s = pySin(pyRadians(n[0]!));
      step = [c, s, -s, c, 0.0, 0.0];
      if (n.length === 3) {
        step = multiply(multiply([1.0, 0.0, 0.0, 1.0, -n[1]!, -n[2]!], step), [1.0, 0.0, 0.0, 1.0, n[1]!, n[2]!]);
      }
    } else if (name === "matrix" && n.length === 6) {
      step = [n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!];
    } else {
      throw new PDFExportError(`cannot read transform ${pyQuote(value)}`);
    }
    // The leftmost transform is the outermost one.
    result = multiply(step, result);
  }
  return result;
}

function transformCommands(commands: readonly drawing.Command[], m: Matrix): drawing.Command[] {
  const out: drawing.Command[] = [];
  for (const c of commands) {
    const pts: number[] = [];
    for (let i = 1; i < c.length; i += 2) pts.push(...apply(m, c[i] as number, c[i + 1] as number));
    out.push([c[0], ...pts]);
  }
  return out;
}

function roundedRect(x: number, y: number, w: number, h: number, rx: number, ry: number): drawing.Command[] {
  rx = pyMin(pyMax(rx, 0.0), w / 2.0);
  ry = pyMin(pyMax(ry, 0.0), h / 2.0);
  if (rx <= 0.0 || ry <= 0.0) return drawing.rect(x, y, w, h);
  const kx = rx * (1.0 - drawing.KAPPA);
  const ky = ry * (1.0 - drawing.KAPPA);
  const r = x + w;
  const b = y + h;
  return [
    ["M", x + rx, y], ["L", r - rx, y], ["C", r - kx, y, r, y + ky, r, y + ry],
    ["L", r, b - ry], ["C", r, b - ky, r - kx, b, r - rx, b],
    ["L", x + rx, b], ["C", x + kx, b, x, b - ky, x, b - ry],
    ["L", x, y + ry], ["C", x, y + ky, x + kx, y, x + rx, y], ["Z"],
  ];
}

function pointsAttr(value: string): Point[] {
  const n = splitWsComma(pyStrip(value))
    .filter((v) => v)
    .map((v) => num(v, "points"));
  if (n.length % 2) throw new PDFExportError(`odd number of coordinates in points ${pyQuote(value.slice(0, 30))}`);
  const out: Point[] = [];
  for (let i = 0; i < n.length; i += 2) out.push([n[i]!, n[i + 1]!]);
  return out;
}

function pathOps(commands: Iterable<drawing.Command>): string[] {
  const ops: string[] = [];
  for (const c of commands) {
    if (c[0] === "M") ops.push(`${fmt(c[1] as number)} ${fmt(c[2] as number)} m`);
    else if (c[0] === "L") ops.push(`${fmt(c[1] as number)} ${fmt(c[2] as number)} l`);
    else if (c[0] === "C") ops.push(c.slice(1).map((v) => fmt(v as number)).join(" ") + " c");
    else ops.push("h");
  }
  return ops;
}

/** First point and outgoing angle, last point and incoming angle, of an open path. */
function endDirections(commands: readonly drawing.Command[]): [Point, number, Point, number] | null {
  const pts: Point[] = [];
  for (const c of commands) for (let i = 1; i < c.length; i += 2) pts.push([c[i] as number, c[i + 1] as number]);
  if (pts.length < 2) return null;

  const angle = (origin: Point, others: Iterable<Point>, flip: boolean): number => {
    for (const p of others) {
      const dx = p[0] - origin[0];
      const dy = p[1] - origin[1];
      if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9) return flip ? pyAtan2(-dy, -dx) : pyAtan2(dy, dx);
    }
    return 0.0;
  };

  return [pts[0]!, angle(pts[0]!, pts.slice(1), false), pts[pts.length - 1]!, angle(pts[pts.length - 1]!, pts.slice(0, -1).reverse(), true)];
}

// ------------------------------------------------------------------------- text

function fontKey(style: Record<string, string>): FontKey {
  const families = style["font-family"]!.split(",").map((f) => pyStrip(pyStrip(f).replace(/^['"]+|['"]+$/g, "")).toLowerCase());
  const generic = families[families.length - 1] ?? "";
  let family: string;
  if (generic === "serif" || (generic !== "sans-serif" && generic !== "monospace" && families.some((f) => f.includes("times") || f.endsWith(" serif")))) {
    family = "serif";
  } else if (generic === "monospace" || families.some((f) => f.includes("courier") || f.includes("mono"))) {
    family = "mono";
  } else {
    family = "sans";
  }
  const weight = pyStrip(style["font-weight"]!).toLowerCase();
  const bold = weight === "bold" || weight === "bolder" || (/^\d+$/.test(weight) && parseInt(weight, 10) >= 600);
  const italic = ["italic", "oblique"].includes(pyStrip(style["font-style"]!).toLowerCase());
  return [family, bold, italic];
}

/** Advance of `ch` as a fraction of the font size. */
function charWidth(ch: string, key: FontKey): number {
  const [family, bold, italic] = key;
  if (family === "mono") return 0.6;
  if (family === "serif") {
    const w = serifTable(bold, italic).get(ch.codePointAt(0)!);
    if (w !== undefined) return w / serif.UNITS_PER_EM;
  }
  return sansCharWidth(ch, bold);
}

function pdfString(data: readonly number[]): string {
  let out = "";
  for (const byte of data) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out += "\\" + String.fromCharCode(byte);
    else if (byte >= 0x20 && byte < 0x7f) out += String.fromCharCode(byte);
    else out += "\\" + byte.toString(8).padStart(3, "0");
  }
  return "(" + out + ")";
}

// ------------------------------------------------------------------ XML reading

/** An element of the parsed SVG: the parts of `xml.etree.ElementTree.Element` the writer uses. */
class XEl {
  attrib = new Map<string, string>();
  children: XEl[] = [];
  text: string | null = null;
  tail: string | null = null;
  constructor(public tag: string) {}

  *iter(): Generator<XEl> {
    yield this;
    for (const c of this.children) yield* c.iter();
  }
}

class XMLError extends Error {}

const ENTITIES: Readonly<Record<string, string>> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const NAME_RE = /[^\s/>=<"']+/y;

function decodeEntities(text: string): string {
  return text.replace(/&([^;&\s]*);?/g, (all, name: string) => {
    if (!all.endsWith(";")) throw new XMLError("unterminated entity reference");
    if (name.startsWith("#")) {
      const cp = name[1] === "x" ? (/^[0-9a-fA-F]+$/.test(name.slice(2)) ? parseInt(name.slice(2), 16) : NaN) : /^\d+$/.test(name.slice(1)) ? parseInt(name.slice(1), 10) : NaN;
      if (!(cp >= 1 && cp <= 0x10ffff) || (cp >= 0xd800 && cp <= 0xdfff)) throw new XMLError("reference to invalid character number");
      return String.fromCodePoint(cp);
    }
    if (!Object.hasOwn(ENTITIES, name)) throw new XMLError("undefined entity");
    return ENTITIES[name]!;
  });
}

function localName(name: string): string {
  const i = name.lastIndexOf(":");
  return i < 0 ? name : name.slice(i + 1);
}

/** A small non-validating XML reader: elements, attributes, text, CDATA; comments and processing instructions are dropped. */
function parseXml(source: string): XEl {
  const s = source.replace(/\r\n?/g, "\n");
  let pos = 0;
  let root: XEl | null = null;
  const stack: XEl[] = [];
  let pending = ""; // text collected since the last tag
  let last: XEl | null = null; // last closed child, whose tail the pending text becomes

  const flush = (): void => {
    if (!pending) return;
    const top = stack[stack.length - 1];
    if (top) {
      if (last) last.tail = (last.tail ?? "") + pending;
      else top.text = (top.text ?? "") + pending;
    } else if (/\S/.test(pending)) {
      throw new XMLError(root ? "junk after document element" : "syntax error");
    }
    pending = "";
  };
  const fail = (msg: string): never => {
    const line = s.slice(0, pos).split("\n").length;
    throw new XMLError(`${msg}: line ${line}`);
  };

  while (pos < s.length) {
    const lt = s.indexOf("<", pos);
    if (lt < 0) {
      pending += decodeEntities(s.slice(pos));
      pos = s.length;
      break;
    }
    if (lt > pos) pending += decodeEntities(s.slice(pos, lt));
    pos = lt;
    if (s.startsWith("<!--", pos)) {
      const end = s.indexOf("-->", pos + 4);
      if (end < 0) fail("unclosed token");
      pos = end + 3;
    } else if (s.startsWith("<![CDATA[", pos)) {
      const end = s.indexOf("]]>", pos + 9);
      if (end < 0) fail("unclosed CDATA section");
      if (!stack.length) fail("syntax error");
      pending += s.slice(pos + 9, end);
      pos = end + 3;
    } else if (s.startsWith("<?", pos)) {
      const end = s.indexOf("?>", pos + 2);
      if (end < 0) fail("unclosed token");
      pos = end + 2;
    } else if (s.startsWith("<!", pos)) {
      // DOCTYPE: skip to the closing ">" (with one level of [...] for an internal subset)
      let depth = 0;
      let i = pos + 2;
      for (; i < s.length; i++) {
        if (s[i] === "[") depth++;
        else if (s[i] === "]") depth--;
        else if (s[i] === ">" && depth <= 0) break;
      }
      if (i >= s.length) fail("unclosed token");
      pos = i + 1;
    } else if (s.startsWith("</", pos)) {
      flush();
      const end = s.indexOf(">", pos);
      if (end < 0) fail("unclosed token");
      const name = s.slice(pos + 2, end).trim();
      const top = stack.pop();
      if (!top || top.tag !== localName(name)) fail("mismatched tag");
      last = top!;
      pos = end + 1;
      if (!stack.length) last = null;
    } else {
      flush();
      pos++;
      NAME_RE.lastIndex = pos;
      const nm = NAME_RE.exec(s);
      if (!nm) fail("not well-formed (invalid token)");
      const el = new XEl(localName(nm![0]));
      pos += nm![0].length;
      const seen = new Set<string>();
      let selfClosing = false;
      for (;;) {
        while (pos < s.length && /\s/.test(s[pos]!)) pos++;
        if (pos >= s.length) fail("unclosed token");
        if (s[pos] === ">") {
          pos++;
          break;
        }
        if (s.startsWith("/>", pos)) {
          pos += 2;
          selfClosing = true;
          break;
        }
        NAME_RE.lastIndex = pos;
        const am = NAME_RE.exec(s);
        if (!am) fail("not well-formed (invalid token)");
        const aname = am![0];
        pos += aname.length;
        while (pos < s.length && /\s/.test(s[pos]!)) pos++;
        if (s[pos] !== "=") fail("syntax error");
        pos++;
        while (pos < s.length && /\s/.test(s[pos]!)) pos++;
        const quote = s[pos];
        if (quote !== '"' && quote !== "'") fail("not well-formed (invalid token)");
        const close = s.indexOf(quote!, pos + 1);
        if (close < 0) fail("unclosed token");
        const raw = s.slice(pos + 1, close);
        if (raw.includes("<")) fail("not well-formed (invalid token)");
        pos = close + 1;
        if (seen.has(aname)) fail("duplicate attribute");
        seen.add(aname);
        if (aname === "xmlns" || aname.startsWith("xmlns:")) continue;
        el.attrib.set(localName(aname), decodeEntities(raw.replace(/[\t\n]/g, " ")));
      }
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(el);
      else if (root) fail("junk after document element");
      else root = el;
      last = null;
      if (selfClosing) last = stack.length ? el : null;
      else stack.push(el);
    }
  }
  flush();
  if (stack.length) fail("no element found");
  if (!root) throw new XMLError("no element found");
  return root;
}

// ----------------------------------------------------------------------- writer

interface Marker {
  element: XEl;
  viewBox: readonly [number, number, number, number];
  ref: Point;
  size: Point;
  orient: string;
}

interface Shadow {
  dx: number;
  dy: number;
  sigma: number;
  color: RGB;
  opacity: number;
}

class Resources {
  fonts = new Map<string, string>(); // PostScript name -> F1
  states = new Map<string, readonly [number, number, string]>(); // (ca, CA) -> G1
  forms: Uint8Array[] = []; // content of X1, X2, ...
  unsupported = new Set<string>();

  font(name: string): string {
    let tag = this.fonts.get(name);
    if (tag === undefined) {
      tag = `F${this.fonts.size + 1}`;
      this.fonts.set(name, tag);
    }
    return tag;
  }

  state(fillAlpha: number, strokeAlpha: number): string {
    const ca = pyRound(fillAlpha, 4);
    const sa = pyRound(strokeAlpha, 4);
    const key = `${Object.is(ca, -0) ? "-0" : ca},${Object.is(sa, -0) ? "-0" : sa}`;
    let entry = this.states.get(key);
    if (entry === undefined) {
      entry = [ca, sa, `G${this.states.size + 1}`];
      this.states.set(key, entry);
    }
    return entry[2];
  }
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c > 0x7f) throw new PDFExportError("non-ASCII text in a PDF object");
    out[i] = c;
  }
  return out;
}

type Style = Record<string, string>;

function reference(value: string, what: string): string {
  const m = /^url\(\s*['"]?#([^)'"]+)['"]?\s*\)$/.exec(pyStrip(value));
  if (!m) throw new PDFExportError(`cannot read ${what} reference ${pyQuote(value)}`);
  return m[1]!;
}

class Converter {
  viewBox: readonly [number, number, number, number];
  width: number;
  height: number;
  root: XEl;
  res = new Resources();
  markers = new Map<string, Marker>();
  shadows = new Map<string, Shadow>();

  constructor(root: XEl) {
    if (root.tag !== "svg") throw new PDFExportError("not an SVG document");
    const a = root.attrib;
    let box = splitWsComma(pyStrip(a.get("viewBox") ?? ""))
      .filter((v) => v)
      .map((v) => num(v, "viewBox"));
    if (box.length !== 4) {
      const width = a.get("width");
      const height = a.get("height");
      if (width === undefined || height === undefined) throw new PDFExportError("the SVG needs a viewBox, or a width and a height");
      box = [0.0, 0.0, num(width, "width"), num(height, "height")];
    }
    this.viewBox = [box[0]!, box[1]!, box[2]!, box[3]!];
    this.width = a.has("width") && !a.get("width")!.endsWith("%") ? num(a.get("width")!, "width") : box[2]!;
    this.height = a.has("height") && !a.get("height")!.endsWith("%") ? num(a.get("height")!, "height") : box[3]!;
    if (pyMin(this.width, this.height, box[2]!, box[3]!) <= 0.0) throw new PDFExportError("the SVG has no area");
    this.root = root;
    for (const el of root.iter()) {
      if (el.tag === "marker") this.readMarker(el);
      else if (el.tag === "filter") this.readFilter(el);
    }
  }

  // -- definitions

  private readMarker(el: XEl): void {
    const a = el.attrib;
    const size: Point = [num(a.get("markerWidth") ?? "3", "markerWidth"), num(a.get("markerHeight") ?? "3", "markerHeight")];
    let vb = splitWsComma(pyStrip(a.get("viewBox") ?? ""))
      .filter((v) => v)
      .map((v) => num(v, "viewBox"));
    if (vb.length !== 4) vb = [0.0, 0.0, size[0], size[1]];
    if (a.has("id")) {
      this.markers.set(a.get("id")!, {
        element: el,
        viewBox: [vb[0]!, vb[1]!, vb[2]!, vb[3]!],
        ref: [num(a.get("refX") ?? "0", "refX"), num(a.get("refY") ?? "0", "refY")],
        size,
        orient: a.get("orient") ?? "0",
      });
    }
  }

  private readFilter(el: XEl): void {
    const a = el.attrib;
    const children = el.children;
    if (children.length !== 1 || children[0]!.tag !== "feDropShadow") {
      throw new PDFExportError("only a single feDropShadow filter is supported in PDF export");
    }
    const s = children[0]!.attrib;
    const sigma = num(splitWsComma(pyStrip(s.get("stdDeviation") ?? "2")).filter((v) => v)[0] ?? "", "stdDeviation");
    const col = color(s.get("flood-color") ?? "#000000") ?? ([0.0, 0.0, 0.0] as RGB);
    if (a.has("id")) {
      this.shadows.set(a.get("id")!, {
        dx: num(s.get("dx") ?? "2", "dx"),
        dy: num(s.get("dy") ?? "2", "dy"),
        sigma,
        color: col,
        opacity: num(s.get("flood-opacity") ?? "1", "flood-opacity"),
      });
    }
  }

  // -- document

  page(): string {
    const [vx, vy, vw, vh] = this.viewBox;
    const sx = this.width / vw;
    const sy = this.height / vh;
    // px -> pt, flip the y axis, then map the viewBox onto the page.
    const out = [
      `${fmt(PX_TO_PT * sx)} 0 0 ${fmt(-PX_TO_PT * sy)} ` +
        `${fmt(-vx * sx * PX_TO_PT)} ${fmt((this.height + vy * sy) * PX_TO_PT)} cm`,
    ];
    const style: Style = { ...DEFAULTS };
    for (const child of this.root.children) this.draw(child, style, out);
    return out.join("\n") + "\n";
  }

  private style(a: ReadonlyMap<string, string>, inherited: Style): Style {
    const unknown = [...a.keys()].filter((k) => !ATTRIBUTES.has(k)).sort();
    if (unknown.length) throw new PDFExportError(`SVG attribute(s) ${unknown.join(", ")} are not supported in PDF export`);
    const style = { ...inherited };
    for (const name of INHERITED) {
      if (a.has(name) && a.get(name) !== "inherit") style[name] = a.get(name)!;
    }
    return style;
  }

  private draw(el: XEl, inherited: Style, out: string[]): void {
    const name = el.tag;
    if (!ELEMENTS.has(name)) throw new PDFExportError(`SVG element <${name}> is not supported in PDF export`);
    if (["defs", "title", "desc", "marker", "filter"].includes(name)) return;
    const a = el.attrib;
    const style = this.style(a, inherited);
    const opacity = a.has("opacity") ? num(a.get("opacity")!, "opacity") : 1.0;
    if (name === "g" || name === "svg") {
      this.group(el, a, style, opacity, out);
      return;
    }
    out.push("q");
    if (a.has("transform")) out.push(parseTransform(a.get("transform")!).map(fmt).join(" ") + " cm");
    if (name === "text") {
      this.text(el, a, style, opacity, out);
    } else {
      const commands = this.outline(name, a);
      if (commands.length) this.paint(commands, a, style, opacity, out);
    }
    out.push("Q");
  }

  private group(el: XEl, a: ReadonlyMap<string, string>, style: Style, opacity: number, out: string[]): void {
    const body: string[] = [];
    if (a.has("filter") && a.get("filter") !== "none") {
      const shadow = this.shadows.get(reference(a.get("filter")!, "filter"));
      if (shadow === undefined) throw new PDFExportError(`filter ${pyQuote(a.get("filter")!)} is not defined`);
      this.shadow(el, shadow, body);
    }
    for (const child of el.children) this.draw(child, style, body);
    out.push("q");
    if (a.has("transform")) out.push(parseTransform(a.get("transform")!).map(fmt).join(" ") + " cm");
    if (opacity < 1.0) {
      // A group fades as one image, so it is drawn as a transparency group.
      this.res.forms.push(ascii(body.join("\n") + "\n"));
      out.push(`/${this.res.state(opacity, opacity)} gs`);
      out.push(`/X${this.res.forms.length} Do`);
    } else {
      out.push(...body);
    }
    out.push("Q");
  }

  // -- shapes

  private outline(name: string, a: ReadonlyMap<string, string>): drawing.Command[] {
    const vb = this.viewBox;
    const n = (key: string, dflt = 0.0): number => {
      if (!a.has(key)) return dflt;
      const value = a.get(key)!;
      if (value.endsWith("%")) {
        const span = ["x", "width", "x1", "x2", "cx", "rx"].includes(key) ? vb[2] : vb[3];
        return (num(value.slice(0, -1), key) / 100.0) * span;
      }
      return num(value, key);
    };

    if (name === "path") {
      try {
        return drawing.parsePath(a.get("d") ?? "");
      } catch (exc) {
        if (exc instanceof ValueError) throw new PDFExportError(exc.message);
        throw exc;
      }
    }
    if (name === "rect") {
      const w = n("width");
      const h = n("height");
      if (w <= 0.0 || h <= 0.0) return [];
      const rx = n("rx", n("ry", 0.0));
      return roundedRect(n("x"), n("y"), w, h, rx, n("ry", rx));
    }
    if (name === "circle") return n("r") > 0.0 ? drawing.ellipse(n("cx"), n("cy"), n("r")) : [];
    if (name === "ellipse") return n("rx") > 0.0 && n("ry") > 0.0 ? drawing.ellipse(n("cx"), n("cy"), n("rx"), n("ry")) : [];
    if (name === "line") return [["M", n("x1"), n("y1")], ["L", n("x2"), n("y2")]];
    if (name === "polyline" || name === "polygon") return drawing.polyline(pointsAttr(a.get("points") ?? ""), name === "polygon");
    throw new PDFExportError(`SVG element <${name}> is not supported in PDF export`);
  }

  private paint(commands: readonly drawing.Command[], a: ReadonlyMap<string, string>, style: Style, opacity: number, out: string[]): void {
    const fill = color(style["fill"]!);
    let stroke = color(style["stroke"]!);
    const width = num(style["stroke-width"]!, "stroke-width");
    if (width <= 0.0) stroke = null;
    const fillAlpha = opacity * num(style["fill-opacity"]!, "fill-opacity");
    const strokeAlpha = opacity * num(style["stroke-opacity"]!, "stroke-opacity");
    if (fill !== null || stroke !== null) {
      if (fillAlpha < 1.0 || strokeAlpha < 1.0) out.push(`/${this.res.state(fillAlpha, strokeAlpha)} gs`);
      if (fill !== null) out.push(fill.map(fmt).join(" ") + " rg");
      if (stroke !== null) {
        out.push(stroke.map(fmt).join(" ") + " RG");
        out.push(`${fmt(width)} w`);
        const cap = ({ butt: 0, round: 1, square: 2 } as Record<string, number>)[style["stroke-linecap"]!] ?? 0;
        const join = ({ miter: 0, round: 1, bevel: 2 } as Record<string, number>)[style["stroke-linejoin"]!] ?? 0;
        if (cap) out.push(`${cap} J`);
        if (join) out.push(`${join} j`);
        else out.push("4 M"); // the SVG miter limit
        const dash = pyStrip(style["stroke-dasharray"]!);
        if (dash && dash !== "none") {
          let lengths = splitWsComma(dash)
            .filter((v) => v)
            .map((v) => num(v, "stroke-dasharray"));
          if (lengths.length % 2) lengths = [...lengths, ...lengths];
          if (lengths.some((v) => v < 0.0)) throw new PDFExportError(`negative length in stroke-dasharray ${pyQuote(dash)}`);
          if (pySum(lengths) > 0.0) out.push("[" + lengths.map(fmt).join(" ") + "] 0 d");
        }
      }
      out.push(...pathOps(commands));
      out.push(fill !== null && stroke !== null ? "B" : fill !== null ? "f" : "S");
    }
    const ends = endDirections(commands);
    for (const key of ["marker-start", "marker-end"]) {
      if (a.has(key) && a.get(key) !== "none" && ends !== null) {
        const marker = this.markers.get(reference(a.get(key)!, key));
        if (marker === undefined) throw new PDFExportError(`marker ${pyQuote(a.get(key)!)} is not defined`);
        const [point, angle] = key === "marker-start" ? [ends[0], ends[1]] : [ends[2], ends[3]];
        this.drawMarker(marker, point, angle, key === "marker-start", width, out);
      }
    }
  }

  private drawMarker(marker: Marker, point: Point, angle: number, atStart: boolean, strokeWidth: number, out: string[]): void {
    const orient = pyStrip(marker.orient);
    let theta: number;
    if (orient === "auto-start-reverse") theta = atStart ? angle + Math.PI : angle;
    else if (orient === "auto") theta = angle;
    else theta = pyRadians(num(orient.endsWith("deg") ? orient.slice(0, -3) : orient, "orient"));
    const [vx, vy, vw, vh] = marker.viewBox;
    if (vw <= 0.0 || vh <= 0.0) return;
    // markerUnits is strokeWidth; the viewBox is fitted into the marker box.
    const scale = pyMin(marker.size[0] / vw, marker.size[1] / vh) * strokeWidth;
    const c = pyCos(theta);
    const s = pySin(theta);
    let m = multiply([1.0, 0.0, 0.0, 1.0, -marker.ref[0], -marker.ref[1]], [scale, 0.0, 0.0, scale, 0.0, 0.0]);
    m = multiply(multiply(m, [c, s, -s, c, 0.0, 0.0]), [1.0, 0.0, 0.0, 1.0, point[0], point[1]]);
    out.push("q");
    out.push(m.map(fmt).join(" ") + " cm");
    out.push(`${fmt(vx)} ${fmt(vy)} ${fmt(vw)} ${fmt(vh)} re W n`);
    const style: Style = { ...DEFAULTS };
    for (const child of marker.element.children) this.draw(child, style, out);
    out.push("Q");
  }

  // -- shadows

  private silhouette(el: XEl, m: Matrix, inheritedFill: string, into: drawing.Command[]): void {
    const name = el.tag;
    const a = el.attrib;
    if (a.has("transform")) m = multiply(parseTransform(a.get("transform")!), m);
    const fill = a.get("fill") ?? inheritedFill;
    if (name === "g") {
      for (const child of el.children) this.silhouette(child, m, fill, into);
    } else if (["path", "rect", "circle", "ellipse", "polygon"].includes(name) && color(fill) !== null) {
      into.push(...transformCommands(this.outline(name, a), m));
    }
  }

  /** Stand-in for a blurred drop shadow: the group's outline, in fading rings. */
  private shadow(group: XEl, shadow: Shadow, out: string[]): void {
    const outline: drawing.Command[] = [];
    for (const child of group.children) this.silhouette(child, [1.0, 0.0, 0.0, 1.0, shadow.dx, shadow.dy], DEFAULTS["fill"]!, outline);
    if (!outline.length || shadow.opacity <= 0.0) return;
    const sigma = pyMax(shadow.sigma, 0.0);

    /** Opacity of a blurred edge `distance` outside it. */
    const target = (distance: number): number => {
      if (sigma === 0.0) return distance <= 0.0 ? shadow.opacity : 0.0;
      return shadow.opacity * 0.5 * (1.0 - pyErf(distance / (sigma * Math.sqrt(2.0))));
    };

    // Band k lies between ring k-1 and ring k; every ring from k outward covers it.
    const edges = sigma > 0.0 ? [0.0, ...SHADOW_RINGS.map((r) => r * sigma)] : [0.0];
    const wanted = [target(-pyHypot(shadow.dx, shadow.dy) / 2.0)];
    for (let k = 1; k < edges.length; k++) wanted.push(target((edges[k - 1]! + edges[k]!) / 2.0));
    const alphas: number[] = [];
    let outer = 0.0;
    for (const t of [...wanted].reverse()) {
      alphas.push(pyMax(0.0, 1.0 - (1.0 - t) / (1.0 - outer)));
      outer = t;
    }
    alphas.reverse();
    const path = pathOps(outline);
    out.push("q");
    out.push(shadow.color.map(fmt).join(" ") + " rg");
    out.push(shadow.color.map(fmt).join(" ") + " RG");
    out.push("1 j 1 J");
    for (let k = edges.length - 1; k > 0; k--) {
      out.push(`/${this.res.state(alphas[k]!, alphas[k]!)} gs ${fmt(2.0 * edges[k]!)} w`);
      out.push(...path);
      out.push("S");
    }
    out.push(`/${this.res.state(alphas[0]!, alphas[0]!)} gs`);
    out.push(...path);
    out.push("f");
    out.push("Q");
  }

  // -- text

  private text(el: XEl, a: ReadonlyMap<string, string>, style: Style, opacity: number, out: string[]): void {
    const preserve = a.get("space") === "preserve";
    const pen = [num(a.get("x") ?? "0", "x"), num(a.get("y") ?? "0", "y")];

    const clean = (text: string | null): string => {
      if (!text) return "";
      return preserve ? text : pyStrip(text.replace(WS_RUN, " "));
    };

    this.chunk(clean(el.text), a, style, opacity, pen, out);
    for (const span of el.children) {
      if (span.tag !== "tspan") throw new PDFExportError(`<${span.tag}> inside <text> is not supported in PDF export`);
      if (span.children.length) throw new PDFExportError("nested <tspan> is not supported in PDF export");
      const sa = span.attrib;
      const spanStyle = this.style(sa, style);
      if (sa.has("x")) pen[0] = num(sa.get("x")!, "x");
      if (sa.has("y")) pen[1] = num(sa.get("y")!, "y");
      pen[1] = pen[1]! + num(sa.get("dy") ?? "0", "dy");
      this.chunk(clean(span.text), sa, spanStyle, opacity, pen, out);
      this.chunk(clean(span.tail), new Map(), style, opacity, pen, out);
    }
  }

  /** Draw one run of text at the pen and move the pen past it. */
  private chunk(text: string, a: ReadonlyMap<string, string>, style: Style, opacity: number, pen: number[], out: string[]): void {
    if (!text) return;
    const size = num(style["font-size"]!, "font-size");
    const fill = color(style["fill"]!);
    const key = fontKey(style);
    const chars = [...text];
    const advances = chars.map((ch) => charWidth(ch, key) * size);
    const natural = pySum(advances);
    let stretch = 1.0;
    if (a.has("textLength") && natural > 0.0) stretch = num(a.get("textLength")!, "textLength") / natural;
    const width = natural * stretch;
    const anchor = style["text-anchor"];
    const x = pen[0]! - (anchor === "middle" ? width / 2.0 : anchor === "end" ? width : 0.0);
    pen[0] = x + width;
    if (fill === null || size <= 0.0 || !pyStrip(text)) return;
    const baseFont = this.res.font(fontName(key));
    // Split into runs of the text font and runs of the Symbol font.
    const runs: Array<{ font: string; start: number; data: number[] }> = [];
    let cursor = x;
    chars.forEach((ch, i) => {
      const cp = ch.codePointAt(0)!;
      let code: number;
      let font: string;
      const enc = cp1252Encode(cp);
      if (enc !== null) {
        code = enc;
        font = baseFont;
      } else if (SYMBOL.has(cp)) {
        code = SYMBOL.get(cp)!;
        font = this.res.font("Symbol");
      } else {
        this.res.unsupported.add(ch);
        code = 0x3f;
        font = baseFont;
      }
      if (!runs.length || runs[runs.length - 1]!.font !== font) runs.push({ font, start: cursor, data: [] });
      runs[runs.length - 1]!.data.push(code);
      cursor += advances[i]! * stretch;
    });
    const alpha = opacity * num(style["fill-opacity"]!, "fill-opacity");
    if (alpha < 1.0) out.push(`/${this.res.state(alpha, alpha)} gs`);
    out.push(fill.map(fmt).join(" ") + " rg");
    out.push("BT");
    if (Math.abs(stretch - 1.0) > 1e-6) out.push(`${fmt(stretch * 100.0)} Tz`);
    for (const run of runs) {
      // The page is drawn y-down, so each run is flipped upright again.
      out.push(`/${run.font} ${fmt(size)} Tf 1 0 0 -1 ${fmt(run.start)} ${fmt(pen[1]!)} Tm ${pdfString(run.data)} Tj`);
    }
    out.push("ET");
  }
}

// ------------------------------------------------------------------- file layout

/** family -> (ascent, descent, cap height, bounding box, stem, bold stem, italic angle) */
const FONT_SHAPES: Readonly<Record<string, readonly [number, number, number, string, number, number, number]>> = {
  sans: [718, -207, 718, "-170 -228 1003 962", 88, 140, -12],
  serif: [683, -217, 662, "-200 -218 1000 898", 84, 139, -15.5],
  mono: [629, -157, 562, "-113 -250 749 801", 51, 106, -12],
};

/** A standard font, with the widths and description a viewer needs to stand in for it. */
function fontObject(name: string): string {
  if (name === "Symbol") return "<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>";
  const key = FONT_NAMES.find(([, v]) => v === name)![0];
  const [family, bold, italic] = key;
  const [ascent, descent, cap, box, stem, boldStem, angle] = FONT_SHAPES[family]!;
  const widths: number[] = [];
  for (let byte = 32; byte < 256; byte++) {
    const ch = cp1252Decode(byte);
    widths.push(ch === null ? 0 : pyRound(charWidth(ch, key) * 1000));
  }
  let flags = 32 | (family === "mono" ? 1 : 0) | (family === "serif" ? 2 : 0);
  flags |= (italic ? 64 : 0) | (bold ? 262144 : 0);
  const descriptor =
    `<< /Type /FontDescriptor /FontName /${name} /Flags ${flags} /FontBBox [${box}] ` +
    `/ItalicAngle ${fmt(italic ? angle : 0)} /Ascent ${ascent} /Descent ${descent} ` +
    `/CapHeight ${cap} /StemV ${bold ? boldStem : stem} /FontWeight ${bold ? 700 : 400} >>`;
  return (
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding ` +
    `/FirstChar 32 /LastChar 255 /Widths [${widths.join(" ")}] ` +
    `/FontDescriptor ${descriptor} >>`
  );
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** zlib stream made of stored (uncompressed) deflate blocks: the fallback when no deflate function is installed. */
function storedDeflate(data: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  let pos = 0;
  do {
    const n = Math.min(65535, data.length - pos);
    const final = pos + n >= data.length ? 1 : 0;
    parts.push(new Uint8Array([final, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255]), data.subarray(pos, pos + n));
    pos += n;
  } while (pos < data.length);
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % 65521;
    b = (b + a) % 65521;
  }
  parts.push(new Uint8Array([(b >> 8) & 255, b & 255, (a >> 8) & 255, a & 255]));
  return concat(parts);
}

/** MD5 digest as upper-case hex (the PDF file id). */
function md5Hex(data: Uint8Array): string {
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const total = ((data.length + 8) >> 6) + 1;
  const buf = new Uint8Array(total * 64);
  buf.set(data);
  buf[data.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, (data.length << 3) >>> 0, true);
  view.setUint32(buf.length - 4, Math.floor(data.length / 0x20000000) >>> 0, true);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < buf.length; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getUint32(off + i * 4, true);
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i]! + M[g]!) >>> 0;
      A = D;
      D = C;
      C = B;
      const sh = S[(i >> 4) * 4 + (i & 3)]!;
      B = (B + ((F << sh) | (F >>> (32 - sh)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  let hex = "";
  for (const v of [a0, b0, c0, d0]) {
    for (let i = 0; i < 4; i++) hex += ((v >>> (8 * i)) & 255).toString(16).padStart(2, "0");
  }
  return hex.toUpperCase();
}

function textString(value: string): string {
  if (/^[\x00-\x7f]*$/.test(value)) return pdfString([...value].map((c) => c.charCodeAt(0)));
  let hex = "FEFF";
  for (let i = 0; i < value.length; i++) hex += value.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return "<" + hex + ">";
}

function assemble(conv: Converter, content: Uint8Array, title: string | null, producer: string, compress: boolean, deflate: Deflate): Uint8Array {
  const res = conv.res;
  const objects: Uint8Array[] = [];

  const add = (body: Uint8Array): number => {
    objects.push(body);
    return objects.length;
  };

  const stream = (input: Uint8Array, extra = ""): Uint8Array => {
    let data = input;
    let flate = "";
    if (compress) {
      data = deflate(data);
      flate = " /Filter /FlateDecode";
    }
    return concat([ascii(`<<${extra} /Length ${data.length}${flate} >>\nstream\n`), data, ascii("\nendstream")]);
  };

  const catalog = add(new Uint8Array());
  const pages = add(new Uint8Array());
  const page = add(new Uint8Array());
  const fontIds = new Map<string, number>();
  for (const [name, tag] of res.fonts) fontIds.set(tag, add(ascii(fontObject(name))));
  let resources = "<<";
  if (fontIds.size) resources += " /Font << " + [...fontIds].map(([tag, n]) => `/${tag} ${n} 0 R`).join(" ") + " >>";
  if (res.states.size) {
    resources += " /ExtGState << " + [...res.states.values()].map(([ca, CA, tag]) => `/${tag} << /Type /ExtGState /ca ${fmt(ca)} /CA ${fmt(CA)} >>`).join(" ") + " >>";
  }
  const formIds = res.forms.map((_, i) => objects.length + 1 + i);
  if (formIds.length) resources += " /XObject << " + formIds.map((n, i) => `/X${i + 1} ${n} 0 R`).join(" ") + " >>";
  resources += " >>";
  const resourcesId = objects.length + res.forms.length + 1;
  const big = 1_000_000;
  for (const body of res.forms) {
    add(stream(body, ` /Type /XObject /Subtype /Form /BBox [${-big} ${-big} ${big} ${big}] /Group << /S /Transparency /CS /DeviceRGB >> /Resources ${resourcesId} 0 R`));
  }
  if (add(ascii(resources)) !== resourcesId) throw new Error("PDF object numbering is inconsistent");
  const contents = add(stream(content));
  let info = `<< /Producer ${textString(producer)}`;
  if (title) info += ` /Title ${textString(title)}`;
  const infoId = add(ascii(info + " >>"));

  const w = conv.width * PX_TO_PT;
  const h = conv.height * PX_TO_PT;
  objects[catalog - 1] = ascii(`<< /Type /Catalog /Pages ${pages} 0 R >>`);
  objects[pages - 1] = ascii(`<< /Type /Pages /Kids [${page} 0 R] /Count 1 >>`);
  objects[page - 1] = ascii(
    `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${fmt(w)} ${fmt(h)}] ` +
      `/Resources ${resourcesId} 0 R /Contents ${contents} 0 R ` +
      `/Group << /S /Transparency /CS /DeviceRGB >> >>`,
  );

  const parts: Uint8Array[] = [new Uint8Array([...ascii("%PDF-1.4\n%"), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  let length = parts[0]!.length;
  const offsets: number[] = [];
  const push = (chunk: Uint8Array): void => {
    parts.push(chunk);
    length += chunk.length;
  };
  objects.forEach((body, i) => {
    offsets.push(length);
    push(ascii(`${i + 1} 0 obj\n`));
    push(body);
    push(ascii("\nendobj\n"));
  });
  const xref = length;
  push(ascii(`xref\n0 ${objects.length + 1}\n`));
  push(ascii("0000000000 65535 f \n"));
  for (const offset of offsets) push(ascii(`${String(offset).padStart(10, "0")} 00000 n \n`));
  // The id is a digest of the content, so the same diagram gives the same file.
  const digest = md5Hex(concat(parts));
  push(ascii(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoId} 0 R /ID [<${digest}> <${digest}>] >>\nstartxref\n${xref}\n%%EOF\n`));
  return concat(parts);
}

/** Options of `svgToPdf`. */
export interface SvgToPdfOptions {
  /** Document title (an empty or null title is left out). */
  title?: string | null;
  producer?: string;
  /** Deflate the streams (default true). */
  compress?: boolean;
  /** Deflate function for this call; defaults to the one set with `setPdfDeflate`. */
  deflate?: Deflate;
  /** Receives warnings (default: the function set with `setPdfWarn`, else `console.warn`). */
  onWarning?: (message: string) => void;
}

/**
 * A one-page vector PDF of an SVG written by this package.
 *
 * The page is the SVG's size at 0.75 pt per px. The output has no timestamp:
 * the same SVG always gives the same bytes with the same deflate function
 * (`compress: false` gives the same bytes everywhere, at several times the size).
 */
export function svgToPdf(svg: string, options: SvgToPdfOptions = {}): Uint8Array {
  const { title = null, producer = "diagrams-as-code", compress = true } = options;
  let root: XEl;
  try {
    root = parseXml(svg);
  } catch (exc) {
    if (exc instanceof XMLError) throw new PDFExportError(`the SVG is not well-formed: ${exc.message}`);
    throw exc;
  }
  const conv = new Converter(root);
  const content = conv.page();
  if (conv.res.unsupported.size) {
    const shown = [...conv.res.unsupported].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!).join(" ");
    const message = `PDF export: no standard PDF font has the character(s) ${shown}; drawn as '?'`;
    const warn = options.onWarning ?? defaultWarn ?? ((m: string) => globalThis.console?.warn(`UserWarning: ${m}`));
    warn(message);
  }
  return assemble(conv, ascii(content), title, producer, compress, options.deflate ?? defaultDeflate ?? storedDeflate);
}
