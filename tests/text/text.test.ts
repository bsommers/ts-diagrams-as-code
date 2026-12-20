import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { wrapText, LABEL_BELOW_EXTRA, LABEL_BELOW_OFFSET } from "../../src/metrics.js";
import { MathError, MathRun, TextRun, TextStyle, charWidth, hasMarkup, layout, measure, parseMarkup, textWidth, typeset } from "../../src/text/index.js";
import * as M from "../../src/text/math.js";
import * as R from "../../src/text/metrics.js";
import { chr, isAlpha, isCombining, isDigit, isSpace, isWide, pyLen, smallCapsUpper } from "../../src/text/pystr.js";
import * as mg from "../../src/data/math_glyphs.js";
import * as sans from "../../src/data/sans_metrics.js";
import { UNIDATA_VERSION } from "../../src/data/unicode.js";

const corpus = JSON.parse(readFileSync(new URL("../../conformance/units/text.json", import.meta.url), "utf8"));

function boxJson(b: M.MathBox) {
  return { w: b.width, h: b.height, d: b.depth, g: b.glyphs.map((g) => [g.cp, g.x, g.y, g.size]) };
}
function runJson(r: unknown) {
  if (r instanceof MathRun) return { t: "math", w: r.width, box: boxJson(r.box) };
  const t = r as TextRun;
  return { t: "text", text: t.text, w: t.width, size: t.size, bold: t.bold, italic: t.italic };
}
function blockJson(b: ReturnType<typeof layout>) {
  return {
    lines: b.lines.map((ln) => ({ runs: ln.runs.map(runJson), w: ln.width, ascent: ln.ascent, depth: ln.depth, height: ln.height })),
    w: b.width, h: b.height, is_plain: b.isPlain, baselines: b.baselines(10.0),
  };
}
/** First differing record, for a readable failure. */
function firstDiff<T>(items: T[], f: (x: T) => unknown, want: (x: T) => unknown): unknown[] {
  const bad: unknown[] = [];
  for (const it of items) {
    let got: unknown;
    try { got = f(it); } catch (e) { got = { threw: String(e) }; }
    try { expect(got).toEqual(want(it)); } catch { bad.push({ it: JSON.stringify(it).slice(0, 200), got: JSON.stringify(got).slice(0, 300) }); }
    if (bad.length >= 3) break;
  }
  return bad;
}
const styles: TextStyle[] = (corpus.styles as any[]).map((s) => new TextStyle({
  size: s.size, bold: s.bold, italic: s.italic, lineHeight: s.line_height, weight: s.weight, smallCaps: s.small_caps }));

describe("data tables", () => {
  it("font constants", () => {
    expect(R.ASCENT).toBe(corpus.constants.ascent);
    expect(R.DESCENT).toBe(corpus.constants.descent);
    expect(R.CAP_HEIGHT).toBe(corpus.constants.cap_height);
    expect(R.X_HEIGHT).toBe(corpus.constants.x_height);
    expect(LABEL_BELOW_OFFSET).toBe(corpus.constants.label_below_offset);
    expect(LABEL_BELOW_EXTRA).toBe(corpus.constants.label_below_extra);
    expect(M.SYMBOLS.size).toBe(corpus.constants.symbols);
    expect(M.FUNCTIONS.length).toBe(corpus.constants.functions);
  });
  it("covers ASCII", () => {
    for (let cp = 0x20; cp < 0x7f; cp++) expect(sans.REGULAR.has(cp)).toBe(true);
    for (let cp = 0x21; cp < 0x7f; cp++) expect(mg.GLYPHS.has(cp)).toBe(true);
    expect(UNIDATA_VERSION).toBe(corpus.predicates.version);
  });
  it("every math command has an outline", () => {
    expect([...M.SYMBOLS].filter(([, [cp]]) => !M.glyphAvailable(cp)).map(([n]) => n)).toEqual([]);
  });
  it("glyph lookups", () => {
    for (const g of corpus.glyphs) {
      expect(M.glyphAvailable(g.cp)).toBe(g.available);
      if (g.available) {
        expect(M.glyphPath(g.cp)).toBe(g.path);
        expect(M.glyphAdvance(g.cp, 13.0)).toBe(g.adv13);
        expect(M.glyphAdvance(g.cp, 9.5)).toBe(g.adv9);
      }
    }
    expect(() => M.glyphAdvance(0x1f600, 10)).toThrow();
  });
});

describe("unicode predicates match CPython", () => {
  it("sampled code points", () => {
    const bad = [];
    for (const [cp, sp, al, di, co, wi, up] of corpus.predicates.sample as number[][]) {
      const ch = chr(cp);
      const got = [isSpace(ch), isAlpha(ch), isDigit(ch), isCombining(ch), isWide(ch)].map(Number);
      const upper = smallCapsUpper(ch);
      if (got.join() !== [sp, al, di, co, wi].join() || (upper === null ? null : upper.codePointAt(0)) !== up) bad.push(cp.toString(16));
      if (bad.length > 5) break;
    }
    expect(bad).toEqual([]);
  });
  it("counts over every code point", () => {
    const c = { isspace: 0, isalpha: 0, isdigit: 0, combining: 0, wide: 0, small_upper: 0 };
    for (let cp = 0; cp < 0x110000; cp++) {
      if (cp >= 0xd800 && cp < 0xe000) continue;
      const ch = chr(cp);
      if (isSpace(ch)) c.isspace++;
      if (isAlpha(ch)) c.isalpha++;
      if (isDigit(ch)) c.isdigit++;
      if (isCombining(ch)) c.combining++;
      if (isWide(ch)) c.wide++;
      if (smallCapsUpper(ch) !== null) c.small_upper++;
    }
    expect(c).toEqual(corpus.predicates.counts);
  });
  it("pyLen counts code points", () => {
    expect(pyLen("a\u{1f600}b")).toBe(3);
  });
});

describe("metrics", () => {
  it("charWidth", () => {
    const bad = (corpus.widths.chars as number[][]).filter(([cp, r, b]) => charWidth(chr(cp)) !== r || charWidth(chr(cp), true) !== b);
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("textWidth", () => {
    expect(firstDiff(corpus.widths.texts, (c: any) => textWidth(c.text, c.size, c.bold), (c: any) => c.w)).toEqual([]);
  });
  it("textWidth of ASCII pairs", () => {
    const bad = (corpus.widths.pairs as [string, number, number][]).filter(([s, w, b]) => textWidth(s, 13.0) !== w || textWidth(s, 13.0, true) !== b);
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("wrapText", () => {
    expect(firstDiff(corpus.wrap, (c: any) => (c.max_chars === null ? wrapText(c.text) : wrapText(c.text, c.max_chars)), (c: any) => c.lines)).toEqual([]);
  });
});

describe("rich text", () => {
  it("parseMarkup and hasMarkup", () => {
    expect(
      firstDiff(
        corpus.parse,
        (c: any) => ({ src: c.src, lines: parseMarkup(c.src).map((ln) => ln.map((s) => [s.kind, s.text, s.bold, s.italic])), has_markup: hasMarkup(c.src) }),
        (c: any) => c,
      ),
    ).toEqual([]);
  });
  it("layout, measure and toSvg", () => {
    const recs = corpus.layout as any[];
    const bad: unknown[] = [];
    for (const rec of recs) {
      const style = styles[rec.style]!;
      try {
        const block = layout(rec.src, style, rec.max_width);
        if (rec.error !== undefined) { bad.push({ src: rec.src, want: rec.error }); continue; }
        expect(blockJson(block)).toEqual(rec.block);
        expect(measure(rec.src, style, rec.max_width)).toEqual(rec.measure);
        for (const v of rec.svgs) {
          const opts: any = v.family ? { fontFamily: v.family } : { anchor: v.anchor, valign: v.valign, fill: "#123456", precise: v.precise, indent: "  " };
          expect(v.family ? block.toSvg(0.0, 0.0, opts) : block.toSvg(100.5, 50.25, opts)).toBe(v.svg);
        }
      } catch (e) {
        if (rec.error !== undefined && e instanceof MathError && String(e.message) === rec.error) continue;
        bad.push({ src: rec.src, style: rec.style, mw: rec.max_width, err: String(e).slice(0, 300) });
      }
      if (bad.length >= 3) break;
    }
    expect(bad).toEqual([]);
  });
  it("scaled", () => {
    const s = new TextStyle({ size: 9, bold: true }).scaled(17);
    expect([s.size, s.bold]).toEqual([corpus.scaled.size, corpus.scaled.bold]);
  });
});

describe("math typesetting", () => {
  it("matches every corpus record", () => {
    const bad: unknown[] = [];
    for (const rec of corpus.math as any[]) {
      try {
        const box = typeset(rec.src, rec.size);
        if (rec.error !== undefined) bad.push({ src: rec.src, want: rec.error });
        else expect(boxJson(box)).toEqual(rec.box);
      } catch (e) {
        if (rec.error !== undefined && (e as Error).name === rec.type && (e as Error).message === rec.error) continue;
        bad.push({ src: rec.src, size: rec.size, err: String(e).slice(0, 300) });
      }
      if (bad.length >= 3) break;
    }
    expect(bad).toEqual([]);
  });
});

// Ports of the pure-text tests in the Python suite (tests/test_text_engine.py).
describe("ported Python tests", () => {
  it("text_width uses real advances", () => {
    expect(textWidth("iiii", 20)).toBeLessThan(textWidth("mmmm", 20) / 3);
    expect(textWidth("Hello", 10) * 2).toBeCloseTo(textWidth("Hello", 20), 9);
    expect(textWidth("Hello", 20, true)).toBeGreaterThan(textWidth("Hello", 20));
    expect(Math.abs(textWidth("a", 1000) - 556)).toBeLessThanOrEqual(1);
    expect(Math.abs(textWidth(" ", 1000) - 278)).toBeLessThanOrEqual(1);
    expect(Math.abs(textWidth("W", 1000) - 944)).toBeLessThanOrEqual(1);
  });
  it("unknown characters still measure", () => {
    expect(textWidth("\u6f22\u5b57", 10)).toBeCloseTo(20, 9);
    expect(textWidth("\u0301", 10)).toBe(0);
  });
  it("parses markup", () => {
    const [line] = parseMarkup("a **b** *c* $x_i$ d");
    expect(line!.map((s) => [s.kind, s.text, s.bold, s.italic])).toEqual([
      ["text", "a ", false, false], ["text", "b", true, false], ["text", " ", false, false],
      ["text", "c", false, true], ["text", " ", false, false], ["text", "x_i".length ? "x_i" : "", false, false].map((v, i) => (i === 0 ? "math" : v)),
      ["text", " d", false, false],
    ]);
  });
  it("ordinary labels are not markup", () => {
    for (const plain of ["Under $50k Budget", "costs $5 and $10", "2 * 3 * 4", "a * b", "C**", "snake_case_name", "100%", "A & B < C"]) {
      expect(hasMarkup(plain)).toBe(false);
      expect(parseMarkup(plain)).toHaveLength(1);
      expect(parseMarkup(plain)[0]!.map((s) => s.text).join("")).toBe(plain);
    }
  });
  it("escapes and line breaks", () => {
    expect(parseMarkup("a\\nb\nc").map((ln) => ln.map((s) => s.text))).toEqual([["a"], ["b"], ["c"]]);
    expect(parseMarkup("\\$x\\$ and \\*y\\*")[0]!.map((s) => s.text).join("")).toBe("$x$ and *y*");
  });
  it("wraps at max width and never exceeds it", () => {
    const text = "The quick brown fox jumps over the lazy dog near the river bank";
    const block = layout(text, new TextStyle({ size: 12 }), 120);
    expect(block.lines.length).toBeGreaterThan(2);
    expect(block.lines.every((ln) => ln.width <= 120)).toBe(true);
    expect(block.lines.flatMap((ln) => ln.runs.map((r) => (r as TextRun).text)).join(" ")).toBe(text);
  });
  it("a too-wide word gets its own line", () => {
    const block = layout("a Supercalifragilistic b", new TextStyle({ size: 12 }), 40);
    expect(block.lines.map((ln) => (ln.runs[0] as TextRun).text)).toEqual(["a", "Supercalifragilistic", "b"]);
  });
  it("block size and measure agree", () => {
    const block = layout("one\ntwo lines", new TextStyle({ size: 10 }));
    expect(measure("one\ntwo lines", new TextStyle({ size: 10 }))).toEqual([block.width, block.height]);
    expect(block.height).toBeCloseTo(25, 9);
    expect(block.width).toBeCloseTo(textWidth("two lines", 10), 9);
  });
  it("mixed line has text and math runs", () => {
    const block = layout("Valid($a_i, I$) holds", new TextStyle({ size: 16 }));
    expect(block.lines[0]!.runs.map((r) => r.constructor)).toEqual([TextRun, MathRun, TextRun]);
  });
  it("tall math opens the line", () => {
    const plain = layout("x", new TextStyle({ size: 16 }));
    const tall = layout("$\\bigcap_{k} \\Omega_k$", new TextStyle({ size: 16 }));
    expect(tall.height).toBeGreaterThan(plain.height);
    const [base] = tall.baselines(0.0);
    const ln = tall.lines[0]!;
    expect(base! - ln.ascent).toBeGreaterThanOrEqual(-1e-6);
    expect(base! + ln.depth).toBeLessThanOrEqual(tall.height + 1e-6);
  });
  it("letters italic, digits upright; scripts smaller", () => {
    expect(typeset("x2", 10).glyphs.map((g) => g.cp)).toEqual([0x1d465, 0x32]);
    const [base, sub, sup] = typeset("a_i^2", 20).glyphs;
    expect(sub!.size).toBeCloseTo(14, 9);
    expect(sub!.y).toBeGreaterThan(base!.y);
    expect(base!.y).toBeGreaterThan(sup!.y);
    expect(sub!.x).toBe(sup!.x);
  });
  it("math errors are MathError", () => {
    expect(() => typeset("\\mathcal{L}", 10)).toThrow(MathError);
    expect(() => typeset("}", 10)).toThrow(/unexpected '}' at position 0 in \$}\$/);
  });
});
