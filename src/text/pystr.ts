/**
 * Python `str` semantics the text port needs: code point length and indexing,
 * `isspace`, `isalpha`, `isdigit`, `unicodedata.combining`,
 * `unicodedata.east_asian_width`, `str.split()`, `html.escape` and `repr(str)`.
 *
 * Unicode tables come from `src/data/unicode.ts` (generated from CPython).
 */
import { ALPHA, COMBINING, DIGIT, NONPRINTABLE, SMALL_UPPER, WIDE } from "../data/unicode.js";

/** Python `len(s)`: the number of code points. */
export function pyLen(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

/** The code points of `s` as one-character strings (what `for ch in s` yields). */
export function codePoints(s: string): string[] {
  return Array.from(s);
}

/** Python `ord(ch)` for a one-code-point string. */
export function ord(ch: string): number {
  return ch.codePointAt(0)!;
}

/** Python `chr(cp)`. */
export function chr(cp: number): string {
  return String.fromCodePoint(cp);
}

function inRanges(table: readonly number[], cp: number): boolean {
  let lo = 0;
  let hi = (table.length >> 1) - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < table[2 * mid]!) hi = mid - 1;
    else if (cp > table[2 * mid + 1]!) lo = mid + 1;
    else return true;
  }
  return false;
}

/** Python `str.isspace()` for one character (bidirectional classes WS, B, S or category Zs). */
export function isSpace(ch: string): boolean {
  const c = ord(ch);
  return (
    (c >= 9 && c <= 13) || (c >= 0x1c && c <= 0x20) || c === 0x85 || c === 0xa0 || c === 0x1680 ||
    (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f ||
    c === 0x3000
  );
}

/** Python `str.isalpha()` for one character. */
export function isAlpha(ch: string): boolean {
  return inRanges(ALPHA, ord(ch));
}

/** Python `str.isdigit()` for one character. */
export function isDigit(ch: string): boolean {
  return inRanges(DIGIT, ord(ch));
}

/** Python `str.isascii()` for one character. */
export function isAscii(ch: string): boolean {
  return ord(ch) < 0x80;
}

/** Python `unicodedata.combining(ch)` as a boolean (non-zero class). */
export function isCombining(ch: string): boolean {
  return inRanges(COMBINING, ord(ch));
}

/** `unicodedata.east_asian_width(ch) in ("W", "F")`. */
export function isWide(ch: string): boolean {
  return inRanges(WIDE, ord(ch));
}

let smallUpper: Map<number, number> | null = null;

/**
 * For a character that is lower case with a single-character, different upper
 * case (`ch.islower() and ch.upper() != ch and len(ch.upper()) == 1`), that
 * upper case; otherwise null.
 */
export function smallCapsUpper(ch: string): string | null {
  if (smallUpper === null) {
    smallUpper = new Map();
    for (let i = 0; i < SMALL_UPPER.length; i += 2) smallUpper.set(SMALL_UPPER[i]!, SMALL_UPPER[i + 1]!);
  }
  const u = smallUpper.get(ord(ch));
  return u === undefined ? null : chr(u);
}

/** Python `str.split()` with no argument: split on runs of whitespace, drop empties. */
export function pySplit(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of s) {
    if (isSpace(ch)) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** Python `html.escape(s, quote=True)`. */
export function htmlEscape(s: string, quote = true): string {
  let r = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (quote) r = r.replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  return r;
}

/** Python `repr(s)` for a string (non-printable code points are escaped as CPython does). */
export function pyReprStr(s: string): string {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ord(ch);
    if (ch === quote || ch === "\\") out += "\\" + ch;
    else if (ch === "\t") out += "\\t";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (c !== 0x20 && inRanges(NONPRINTABLE, c)) {
      if (c < 0x100) out += "\\x" + c.toString(16).padStart(2, "0");
      else if (c < 0x10000) out += "\\u" + c.toString(16).padStart(4, "0");
      else out += "\\U" + c.toString(16).padStart(8, "0");
    } else out += ch;
  }
  return out + quote;
}
