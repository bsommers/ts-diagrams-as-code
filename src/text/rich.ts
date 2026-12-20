/**
 * Rich text: parse label markup, lay it out, and emit SVG.
 *
 * Markup: `**bold**`, `*italic*`, `$math$` (see `text/math`), and `\n` or a
 * real newline for a line break. A backslash escapes `*` and `$`.
 *
 * Ordinary text stays SVG text, measured from bundled metrics. Math is drawn as
 * glyph outlines, so it looks the same in every viewer.
 */
import { pyFormatFixed, pyRound, pyStr, pySum } from "../py/format.js";
import * as _math from "./math.js";
import * as _metrics from "./metrics.js";
import { htmlEscape, isSpace, smallCapsUpper } from "./pystr.js";

export const SANS_STACK = "Helvetica, Arial, 'Liberation Sans', Arimo, sans-serif";

/** Python `max(a, b)` (keeps `a` unless `b` is strictly larger). */
function pmax(a: number, b: number): number {
  return b > a ? b : a;
}
/** Python `min(a, b)` (keeps `a` unless `b` is strictly smaller). */
function pmin(a: number, b: number): number {
  return b < a ? b : a;
}

export interface TextStyleInit {
  size?: number;
  bold?: boolean;
  italic?: boolean;
  /** multiple of size */
  lineHeight?: number;
  /** explicit CSS weight; wins over `bold` when drawing */
  weight?: number | null;
  smallCaps?: boolean;
}

/** How a block of text is set. */
export class TextStyle {
  readonly size: number;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly lineHeight: number;
  readonly weight: number | null;
  readonly smallCaps: boolean;

  constructor(init: TextStyleInit = {}) {
    this.size = init.size ?? 13.0;
    this.bold = init.bold ?? false;
    this.italic = init.italic ?? false;
    this.lineHeight = init.lineHeight ?? 1.25;
    this.weight = init.weight ?? null;
    this.smallCaps = init.smallCaps ?? false;
  }

  /** Return a copy of this style with font size `size` px. */
  scaled(size: number): TextStyle {
    return new TextStyle({ ...this, size });
  }
}

/** A run of plain text with its measured width and size (px) and bold / italic flags. */
export class TextRun {
  constructor(
    readonly text: string,
    readonly width: number,
    readonly size: number,
    readonly bold = false,
    readonly italic = false,
  ) {}

  /** Copy with some fields replaced (`dataclasses.replace`). */
  with(changes: Partial<Pick<TextRun, "text" | "width" | "size" | "bold" | "italic">>): TextRun {
    return new TextRun(
      changes.text ?? this.text, changes.width ?? this.width, changes.size ?? this.size,
      changes.bold ?? this.bold, changes.italic ?? this.italic,
    );
  }
}

/** A run holding a typeset math box. */
export class MathRun {
  constructor(readonly box: _math.MathBox) {}

  /** Width in px of the math box. */
  get width(): number {
    return this.box.width;
  }
}

export type Run = TextRun | MathRun;

/** One laid-out line: its runs, width, ascent, depth and line advance (px). */
export class Line {
  constructor(
    readonly runs: readonly Run[],
    readonly width: number,
    /** tallest ink above the baseline */
    readonly ascent: number,
    /** deepest math below the baseline (text descenders excluded) */
    readonly depth: number,
    /** advance to the next line */
    readonly height: number,
  ) {}
}

export interface ToSvgOptions {
  anchor?: string;
  valign?: string;
  fill?: string;
  fontFamily?: string;
  precise?: boolean;
  indent?: string;
}

/** Laid-out text: lines of runs, with the block's overall size. */
export class TextBlock {
  constructor(
    readonly lines: readonly Line[],
    readonly width: number,
    readonly height: number,
    readonly style: TextStyle,
  ) {}

  /** True when every line is a single unstyled text run. */
  get isPlain(): boolean {
    return this.lines.every((ln) => {
      const r = ln.runs[0];
      return ln.runs.length === 1 && r instanceof TextRun && r.bold === this.style.bold && r.italic === this.style.italic;
    });
  }

  /**
   * Baseline y of each line for a block whose top edge is at `top`.
   *
   * Each line's text is centred in its line box by cap height, which is how
   * the eye judges vertical centring of Latin text.
   */
  baselines(top: number): number[] {
    const out: number[] = [];
    let y = top;
    for (const ln of this.lines) {
      const cap = _metrics.CAP_HEIGHT * this.style.size;
      let base = y + (ln.height + cap) / 2.0;
      // Tall math must stay inside its line box: nudge only as far as needed.
      base = pmin(base, y + ln.height - ln.depth);
      base = pmax(base, y + ln.ascent);
      out.push(base);
      y += ln.height;
    }
    return out;
  }

  /**
   * SVG for this block.
   *
   * `x` is the left edge, centre or right edge according to `anchor`
   * (start/middle/end); `y` is the top, middle or bottom according to
   * `valign` (top/middle/bottom). With `precise` every text run carries
   * `textLength` so its width matches the layout in any font.
   */
  toSvg(x: number, y: number, opts: ToSvgOptions = {}): string {
    const anchor = opts.anchor ?? "middle";
    const valign = opts.valign ?? "middle";
    const fill = opts.fill ?? "#000000";
    const fontFamily = opts.fontFamily ?? SANS_STACK;
    const precise = opts.precise ?? false;
    const indent = opts.indent ?? "";
    const top = valign === "top" ? y : valign === "bottom" ? y - this.height : y - this.height / 2.0;
    const family = htmlEscape(fontFamily, false).split('"').join("&quot;");
    const out: string[] = [];
    if (this.isPlain && !precise && this.lines.length > 1) {
      // Plain wrapped text: one <text> with a <tspan> per line.
      const bases = this.baselines(top);
      const attrs = [`text-anchor="${anchor}"`, `fill="${fill}"`, `font-family="${family}"`,
        `font-size="${n(this.style.size)}"`];
      const weight = this.style.weight || (this.style.bold ? 700 : null);
      if (weight) attrs.push(`font-weight="${weight}"`);
      if (this.style.italic) attrs.push('font-style="italic"');
      const spans = this.lines
        .map((ln, i) =>
          `<tspan x="${n(x)}" dy="${n(i === 0 ? 0 : bases[i]! - bases[i - 1]!)}">` +
          `${htmlEscape((ln.runs[0] as TextRun).text)}</tspan>`)
        .join(" ");
      return `${indent}<text x="${n(x)}" y="${n(bases[0]!)}" ${attrs.join(" ")}>${spans}</text>`;
    }
    const bases = this.baselines(top);
    for (let li = 0; li < this.lines.length; li++) {
      const ln = this.lines[li]!;
      const base = bases[li]!;
      let cx: number;
      if (anchor === "middle") cx = x - ln.width / 2.0;
      else if (anchor === "end") cx = x - ln.width;
      else cx = x;
      const single = ln.runs.length === 1 && ln.runs[0] instanceof TextRun;
      for (const run of ln.runs) {
        if (run instanceof MathRun) {
          out.push(mathSvg(run.box, cx, base, fill, indent));
          cx += run.width;
          continue;
        }
        if (!run.text) continue;
        const attrs = [`fill="${fill}"`, `font-family="${family}"`, `font-size="${n(run.size)}"`];
        const weight = this.style.weight && run.bold === this.style.bold
          ? this.style.weight
          : run.bold ? 700 : null;
        if (weight) attrs.push(`font-weight="${weight}"`);
        if (run.italic) attrs.push('font-style="italic"');
        if (single && !precise) {
          // Let the viewer centre the run itself: exact even if its font differs.
          const ax = x;
          attrs.push(`text-anchor="${anchor}"`);
          out.push(`${indent}<text x="${n(ax)}" y="${n(base)}" ${attrs.join(" ")}>${htmlEscape(run.text)}</text>`);
        } else {
          const stripped = run.text;
          attrs.push(`textLength="${n(run.width)}" lengthAdjust="spacingAndGlyphs"`);
          out.push(
            `${indent}<text x="${n(cx)}" y="${n(base)}" xml:space="preserve" ${attrs.join(" ")}>` +
            `${htmlEscape(stripped)}</text>`,
          );
        }
        cx += run.width;
      }
    }
    return out.join("\n");
  }
}

/** Compact fixed-precision number. */
function n(v: number): string {
  const r = pyRound(v, 2);
  const t = Math.trunc(r);
  return r === t ? pyStr(t, false) : pyFormatFixed(r, 2).replace(/0+$/, "");
}

function mathSvg(box: _math.MathBox, x: number, baseline: number, fill: string, indent = ""): string {
  const parts: string[] = [];
  for (const g of box.glyphs) {
    const d = _math.glyphPath(g.cp);
    if (!d) continue;
    const s = g.size / _math.EM;
    parts.push(
      `${indent}<path d="${d}" transform="translate(${n(x + g.x)} ${n(baseline + g.y)}) ` +
      `scale(${pyFormatFixed(s, 5)} ${pyFormatFixed(-s, 5)})" fill="${fill}"/>`,
    );
  }
  return parts.join("\n");
}

// --- parsing -----------------------------------------------------------------

/** A parsed span: plain text or math, with emphasis flags. */
export class Span {
  constructor(
    readonly kind: string, // text | math
    readonly text: string,
    readonly bold = false,
    readonly italic = false,
  ) {}
}

/** Index of the `$` closing the math opened at `start` or -1. */
function findMathEnd(s: readonly string[], start: number): number {
  if (start + 1 >= s.length || isSpace(s[start + 1]!)) return -1;
  let j = start + 1;
  while (j < s.length) {
    if (s[j] === "\\") {
      j += 2;
      continue;
    }
    if (s[j] === "\n") return -1;
    if (s[j] === "$") return !isSpace(s[j - 1]!) ? j : -1;
    j += 1;
  }
  return -1;
}

function startsWith(s: readonly string[], lit: string, at: number): boolean {
  for (let k = 0; k < lit.length; k++) if (s[at + k] !== lit[k]) return false;
  return true;
}

/** Python `s.find(marker, start)` over code points (marker is ASCII). */
function find(s: readonly string[], marker: string, start: number): number {
  for (let k = start; k + marker.length <= s.length; k++) if (startsWith(s, marker, k)) return k;
  return -1;
}

/** Split `source` into lines of styled spans. */
export function parseMarkup(source: string): Span[][] {
  const lines: Span[][] = [[]];
  let buf: string[] = [];
  let bold = false;
  let italic = false;

  const flush = (): void => {
    if (buf.length > 0) {
      lines[lines.length - 1]!.push(new Span("text", buf.join(""), bold, italic));
      buf = [];
    }
  };

  const s = Array.from(source);
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (ch === "\\" && i + 1 < s.length && (s[i + 1] === "*" || s[i + 1] === "$" || s[i + 1] === "\\")) {
      buf.push(s[i + 1]!);
      i += 2;
    } else if (ch === "\n" || startsWith(s, "\\n", i)) {
      // A typed backslash-n breaks the line too, but only out here: inside
      // math it starts a command (\nabla, \neq, \nu).
      i += ch === "\n" ? 0 : 1;
      flush();
      lines.push([]);
      i += 1;
    } else if (ch === "$") {
      const end = findMathEnd(s, i);
      if (end < 0) {
        buf.push(ch);
        i += 1;
      } else {
        flush();
        lines[lines.length - 1]!.push(new Span("math", s.slice(i + 1, end).join("")));
        i = end + 1;
      }
    } else if (startsWith(s, "**", i) && toggles(s, i, 2, bold)) {
      flush();
      bold = !bold;
      i += 2;
    } else if (ch === "*" && toggles(s, i, 1, italic)) {
      flush();
      italic = !italic;
      i += 1;
    } else {
      buf.push(ch);
      i += 1;
    }
  }
  flush();
  return lines;
}

/** Whether the marker at `i` opens or closes emphasis (rather than being literal). */
function toggles(s: readonly string[], i: number, count: number, isOpen: boolean): boolean {
  const marker = "*".repeat(count);
  if (isOpen) return i > 0 && !isSpace(s[i - 1]!);
  const after = s.slice(i + count, i + count + 1)[0];
  if (after === undefined || isSpace(after) || after === "*") return false;
  let close = find(s, marker, i + count);
  while (close !== -1) {
    if (!isSpace(s[close - 1]!) && !s.slice(i, close).includes("\n")) return true;
    close = find(s, marker, close + 1);
  }
  return false;
}

/** True if `source` contains anything beyond a single plain line. */
export function hasMarkup(source: string): boolean {
  if (!source) return false;
  const lines = parseMarkup(source);
  return lines.length > 1 || lines.some((ln) => ln.some((sp) => sp.kind === "math" || sp.bold || sp.italic));
}

// --- layout ------------------------------------------------------------------

function measureSpan(span: Span, style: TextStyle): Run[] {
  if (span.kind === "math") return [new MathRun(_math.typeset(span.text, style.size))];
  const bold = style.bold || span.bold;
  const italic = span.italic ? style.italic !== span.italic : style.italic;
  if (style.smallCaps) return smallCapsRuns(span.text, style.size, bold, italic);
  const text = span.text;
  return [new TextRun(text, _metrics.textWidth(text, style.size, bold), style.size, bold, italic)];
}

/** Size of a small-caps letter relative to a full capital. */
export const SMALL_CAPS_SCALE = 0.8;

/**
 * Split `text` into full-size runs (capitals, digits, punctuation) and reduced upper-case runs.
 *
 * Lower-case letters become upper-case glyphs at `SMALL_CAPS_SCALE` of the
 * size. Both are ordinary text runs in a standard font, so every output
 * (SVG, PDF, PNG) draws and measures them the same way.
 */
function smallCapsRuns(text: string, size: number, bold: boolean, italic: boolean): Run[] {
  const out: Run[] = [];
  for (const [isSmall, chunk] of smallCapsChunks(text)) {
    const shown = isSmall ? Array.from(chunk).map((c) => smallCapsUpper(c) ?? c).join("") : chunk;
    const runSize = isSmall ? size * SMALL_CAPS_SCALE : size;
    out.push(new TextRun(shown, _metrics.textWidth(shown, runSize, bold), runSize, bold, italic));
  }
  return out;
}

function smallCapsChunks(text: string): Array<[boolean, string]> {
  const chunks: Array<[boolean, string]> = [];
  for (const ch of text) {
    const small = smallCapsUpper(ch) !== null;
    const last = chunks[chunks.length - 1];
    if (last !== undefined && last[0] === small) chunks[chunks.length - 1] = [small, last[1] + ch];
    else chunks.push([small, ch]);
  }
  return chunks;
}

/** Break text runs at spaces so a line can wrap between words. */
function splitWords(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    if (run instanceof MathRun) {
      out.push(run);
      continue;
    }
    let word = "";
    for (const ch of run.text) {
      if (ch === " ") {
        if (word) {
          out.push(run.with({ text: word, width: _metrics.textWidth(word, run.size, run.bold) }));
          word = "";
        }
        out.push(run.with({ text: " ", width: _metrics.textWidth(" ", run.size, run.bold) }));
      } else word += ch;
    }
    if (word) out.push(run.with({ text: word, width: _metrics.textWidth(word, run.size, run.bold) }));
  }
  return out;
}

/** Join adjacent text runs that share a style. */
function merge(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const prev = out.length > 0 ? out[out.length - 1]! : null;
    if (
      run instanceof TextRun && prev instanceof TextRun &&
      prev.bold === run.bold && prev.italic === run.italic && prev.size === run.size
    ) {
      const text = prev.text + run.text;
      out[out.length - 1] = prev.with({ text, width: _metrics.textWidth(text, run.size, run.bold) });
    } else out.push(run);
  }
  return out;
}

function strip(runs: Run[]): Run[] {
  while (runs.length > 0 && runs[0] instanceof TextRun && runs[0].text === " ") runs.shift();
  while (runs.length > 0 && runs[runs.length - 1] instanceof TextRun && (runs[runs.length - 1] as TextRun).text === " ") runs.pop();
  return runs;
}

function makeLine(runs: readonly Run[], style: TextStyle): Line {
  const merged = merge(runs);
  const width = pySum(merged.map((r) => r.width));
  let ascent = _metrics.CAP_HEIGHT * style.size;
  let depth = 0.0;
  for (const r of merged) {
    if (r instanceof MathRun) {
      ascent = pmax(ascent, r.box.height);
      depth = pmax(depth, r.box.depth);
    }
  }
  const natural = style.lineHeight * style.size;
  // Tall math (limits, stacked scripts) opens the line up instead of colliding.
  const height = pmax(natural, ascent + depth + 0.2 * style.size);
  return new Line(merged, width, ascent, depth, height);
}

/** Greedy word wrap: each line takes as many words as fit in `limit`. */
function wrap(words: readonly Run[], limit: number): Run[][] {
  const lines: Run[][] = [];
  let current: Run[] = [];
  let width = 0.0;
  for (const word of words) {
    const isSpaceRun = word instanceof TextRun && word.text === " ";
    if (current.length > 0 && !isSpaceRun && width + word.width > limit) {
      lines.push(strip(current));
      current = [];
      width = 0.0;
    }
    if (isSpaceRun && current.length === 0) continue;
    current.push(word);
    width += word.width;
  }
  if (strip(current).length > 0) lines.push(current);
  return lines;
}

/**
 * Wrap into as few lines as `maxWidth` allows, then even the lines out.
 *
 * Greedy wrapping alone leaves a short last line ("Hardware Security" / "Key").
 * Narrowing the limit as far as the line count allows gives lines of similar
 * length without ever exceeding `maxWidth`.
 */
function wrapBalanced(runs: readonly Run[], maxWidth: number): Run[][] {
  const words = splitWords(runs);
  const lines = wrap(words, maxWidth);
  if (lines.length <= 1) return lines;
  const target = lines.length;
  let lo = pySum(runs.map((r) => r.width)) / target;
  let hi = maxWidth;
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2.0;
    if (wrap(words, mid).length <= target) hi = mid;
    else lo = mid;
  }
  return wrap(words, hi);
}

/** Lay out `source` (plain text or markup), wrapping at `maxWidth` if given. */
export function layout(source: string, style: TextStyle | null = null, maxWidth: number | null = null): TextBlock {
  const st = style ?? new TextStyle();
  const lines: Line[] = [];
  for (const spans of parseMarkup(source || "")) {
    const runs: Run[] = spans.flatMap((sp) => measureSpan(sp, st));
    if (maxWidth === null || pySum(runs.map((r) => r.width)) <= maxWidth) {
      lines.push(makeLine(runs, st));
    } else {
      for (const ln of wrapBalanced(runs, maxWidth)) lines.push(makeLine(ln, st));
    }
  }
  if (lines.length === 0) lines.push(makeLine([], st));
  let w = lines[0]!.width;
  for (const ln of lines) w = pmax(w, ln.width);
  return new TextBlock(lines, w, pySum(lines.map((ln) => ln.height)), st);
}

/** (width, height) of `source` once laid out. */
export function measure(source: string, style: TextStyle | null = null, maxWidth: number | null = null): [number, number] {
  const block = layout(source, style, maxWidth);
  return [block.width, block.height];
}
