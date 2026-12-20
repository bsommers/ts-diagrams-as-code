/**
 * Stage 1: spec text to decoded data, refusing anything JSON should not carry.
 *
 * Only JSON is read. On top of `json.loads` this refuses text over `MAX_SPEC_CHARS`, nesting
 * deeper than `MAX_DEPTH` (checked before decoding), duplicate object keys, and the non-standard
 * `NaN` / `Infinity` literals. Nothing is evaluated.
 *
 * `JSON.parse` cannot report positions or duplicate keys, and loses the int/float split, so this
 * module carries a scanner that follows CPython's `_json` accelerator (3.13) step by step: the
 * same messages, the same positions (counted in code points), the same order of checks.
 * Decoded values use the model of {@link ./pyvalue.ts}: objects are `Map`s, floats are `PyFloat`s,
 * ints beyond 2^53 are `bigint`s.
 */
import { ValueError } from "../errors.js";
import { MAX_DEPTH, MAX_SPEC_CHARS, SpecError, issue } from "./model.js";
import { PyFloat, type PyValue, pyReprStr, pyTypeName } from "./pyvalue.js";

/** `json.JSONDecodeError`: `msg` and a code point offset `pos`. */
class JsonDecodeError extends Error {
  constructor(readonly msg: string, readonly pos: number) {
    super(msg);
  }
}

/** True if no array/object nests deeper than `MAX_DEPTH`, strings ignored. */
function depthOk(text: string): boolean {
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "[" || ch === "{") {
      depth++;
      if (depth > MAX_DEPTH) return false;
    } else if (ch === "]" || ch === "}") depth--;
  }
  return true;
}

const MAX_STR_DIGITS = 4300;

class Scanner {
  readonly len: number;
  constructor(readonly s: number[]) {
    this.len = s.length;
  }

  private ws(i: number): number {
    const s = this.s;
    while (i < this.len) {
      const c = s[i]!;
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) i++;
      else break;
    }
    return i;
  }

  private str(from: number, to: number): string {
    let out = "";
    for (let i = from; i < to; i += 8192) out += String.fromCodePoint(...this.s.slice(i, Math.min(i + 8192, to)));
    return out;
  }

  private matches(i: number, word: string): boolean {
    if (i + word.length > this.len) return false;
    for (let k = 0; k < word.length; k++) if (this.s[i + k] !== word.charCodeAt(k)) return false;
    return true;
  }

  /** Python `scan_once`: returns [value, nextIdx]; throws StopIter-like JsonDecodeError("Expecting value"). */
  value(idx: number): [PyValue, number] {
    const s = this.s;
    if (idx >= this.len) throw new JsonDecodeError("Expecting value", idx);
    const c = s[idx]!;
    switch (c) {
      case 0x22:
        return this.string(idx + 1);
      case 0x7b:
        return this.object(idx + 1);
      case 0x5b:
        return this.array(idx + 1);
      case 0x6e: // n
        if (this.matches(idx, "null")) return [null, idx + 4];
        break;
      case 0x74:
        if (this.matches(idx, "true")) return [true, idx + 4];
        break;
      case 0x66:
        if (this.matches(idx, "false")) return [false, idx + 5];
        break;
      case 0x4e: // N
        if (this.matches(idx, "NaN")) throw new ValueError("NaN is not valid JSON");
        break;
      case 0x49: // I
        if (this.matches(idx, "Infinity")) throw new ValueError("Infinity is not valid JSON");
        break;
      case 0x2d: // -
        if (this.matches(idx, "-Infinity")) throw new ValueError("-Infinity is not valid JSON");
        break;
    }
    return this.number(idx);
  }

  private isDigit(i: number): boolean {
    const c = this.s[i];
    return c !== undefined && c >= 0x30 && c <= 0x39;
  }

  private number(start: number): [PyValue, number] {
    const s = this.s;
    const end = this.len - 1;
    let idx = start;
    if (idx <= end && s[idx] === 0x2d) {
      idx++;
      if (idx > end) throw new JsonDecodeError("Expecting value", start);
    }
    if (s[idx]! >= 0x31 && s[idx]! <= 0x39) {
      idx++;
      while (idx <= end && this.isDigit(idx)) idx++;
    } else if (s[idx] === 0x30) {
      idx++;
    } else {
      throw new JsonDecodeError("Expecting value", start);
    }
    let isFloat = false;
    if (idx < end && s[idx] === 0x2e && this.isDigit(idx + 1)) {
      isFloat = true;
      idx += 2;
      while (idx <= end && this.isDigit(idx)) idx++;
    }
    if (idx < end && (s[idx] === 0x65 || s[idx] === 0x45)) {
      const eStart = idx;
      idx++;
      if (idx < end && (s[idx] === 0x2b || s[idx] === 0x2d)) idx++;
      while (idx <= end && this.isDigit(idx)) idx++;
      if (this.isDigit(idx - 1)) isFloat = true;
      else idx = eStart;
    }
    const text = this.str(start, idx);
    if (isFloat) return [new PyFloat(Number(text)), idx];
    const digits = text.startsWith("-") ? text.length - 1 : text.length;
    if (digits > MAX_STR_DIGITS) {
      throw new ValueError(`Exceeds the limit (${MAX_STR_DIGITS} digits) for integer string conversion: value has ${digits} digits; use sys.set_int_max_str_digits() to increase the limit`);
    }
    const n = Number(text);
    if (Number.isSafeInteger(n)) return [n === 0 ? 0 : n, idx];
    return [BigInt(text), idx];
  }

  private hex(i: number): number {
    const c = this.s[i]!;
    if (c >= 0x30 && c <= 0x39) return c - 0x30;
    if (c >= 0x61 && c <= 0x66) return c - 0x61 + 10;
    if (c >= 0x41 && c <= 0x46) return c - 0x41 + 10;
    return -1;
  }

  /** `scanstring_unicode`: `from` is the index just past the opening quote. */
  private string(from: number): [string, number] {
    const s = this.s;
    const len = this.len;
    const begin = from - 1;
    let end = from;
    const out: number[] = [];
    for (;;) {
      let next = end;
      let c = 0;
      for (; next < len; next++) {
        c = s[next]!;
        if (c === 0x22 || c === 0x5c) break;
        if (c <= 0x1f) throw new JsonDecodeError("Invalid control character at", next);
      }
      if (!(c === 0x22 || c === 0x5c) || next >= len) throw new JsonDecodeError("Unterminated string starting at", begin);
      for (let k = end; k < next; k++) out.push(s[k]!);
      next++;
      if (c === 0x22) {
        end = next;
        break;
      }
      if (next === len) throw new JsonDecodeError("Unterminated string starting at", begin);
      c = s[next]!;
      if (c !== 0x75) {
        end = next + 1;
        switch (c) {
          case 0x22:
          case 0x5c:
          case 0x2f:
            break;
          case 0x62:
            c = 0x08;
            break;
          case 0x66:
            c = 0x0c;
            break;
          case 0x6e:
            c = 0x0a;
            break;
          case 0x72:
            c = 0x0d;
            break;
          case 0x74:
            c = 0x09;
            break;
          default:
            throw new JsonDecodeError("Invalid \\escape", end - 2);
        }
        out.push(c);
      } else {
        c = 0;
        next++;
        end = next + 4;
        if (end > len) throw new JsonDecodeError("Invalid \\uXXXX escape", next - 1);
        for (; next < end; next++) {
          const d = this.hex(next);
          if (d < 0) throw new JsonDecodeError("Invalid \\uXXXX escape", end - 5);
          c = (c << 4) | d;
        }
        if (c >= 0xd800 && c <= 0xdbff && end + 6 < len && s[next] === 0x5c && s[next + 1] === 0x75) {
          next += 2;
          let c2 = 0;
          end += 6;
          for (; next < end; next++) {
            const d = this.hex(next);
            if (d < 0) throw new JsonDecodeError("Invalid \\uXXXX escape", end - 5);
            c2 = (c2 << 4) | d;
          }
          if (c2 >= 0xdc00 && c2 <= 0xdfff) c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          else end -= 6;
        }
        out.push(c);
      }
    }
    let text = "";
    for (let i = 0; i < out.length; i += 8192) text += String.fromCodePoint(...out.slice(i, i + 8192));
    return [text, end];
  }

  private object(from: number): [PyValue, number] {
    const s = this.s;
    let idx = this.ws(from);
    const pairs: [string, PyValue][] = [];
    if (idx >= this.len || s[idx] !== 0x7d) {
      for (;;) {
        if (idx >= this.len || s[idx] !== 0x22) throw new JsonDecodeError("Expecting property name enclosed in double quotes", idx);
        const [key, afterKey] = this.string(idx + 1);
        idx = this.ws(afterKey);
        if (idx >= this.len || s[idx] !== 0x3a) throw new JsonDecodeError("Expecting ':' delimiter", idx);
        idx = this.ws(idx + 1);
        const [val, afterVal] = this.value(idx);
        pairs.push([key, val]);
        idx = this.ws(afterVal);
        if (idx < this.len && s[idx] === 0x7d) break;
        if (idx >= this.len || s[idx] !== 0x2c) throw new JsonDecodeError("Expecting ',' delimiter", idx);
        const comma = idx;
        idx = this.ws(idx + 1);
        if (idx < this.len && s[idx] === 0x7d) throw new JsonDecodeError("Illegal trailing comma before end of object", comma);
      }
    }
    // object_pairs_hook: no duplicate keys.
    const out = new Map<string, PyValue>();
    for (const [key, value] of pairs) {
      if (out.has(key)) throw new ValueError(`duplicate key ${pyReprStr(key)}`);
      out.set(key, value);
    }
    return [out, idx + 1];
  }

  private array(from: number): [PyValue, number] {
    const s = this.s;
    let idx = this.ws(from);
    const out: PyValue[] = [];
    if (idx >= this.len || s[idx] !== 0x5d) {
      for (;;) {
        const [val, after] = this.value(idx);
        out.push(val);
        idx = this.ws(after);
        if (idx < this.len && s[idx] === 0x5d) break;
        if (idx >= this.len || s[idx] !== 0x2c) throw new JsonDecodeError("Expecting ',' delimiter", idx);
        const comma = idx;
        idx = this.ws(idx + 1);
        if (idx < this.len && s[idx] === 0x5d) throw new JsonDecodeError("Illegal trailing comma before end of array", comma);
      }
    }
    return [out, idx + 1];
  }

  /** `json.loads` on the whole text. */
  loads(): PyValue {
    if (this.len > 0 && this.s[0] === 0xfeff) throw new JsonDecodeError("Unexpected UTF-8 BOM (decode using utf-8-sig)", 0);
    const [val, end] = this.value(this.ws(0));
    const rest = this.ws(end);
    if (rest !== this.len) throw new JsonDecodeError("Extra data", rest);
    return val;
  }
}

/** Python `json.loads(text)` with the spec hooks; throws `JsonDecodeError` or `ValueError`. */
function loads(text: string): PyValue {
  const cps = Array.from(text, (ch) => ch.codePointAt(0)!);
  try {
    return new Scanner(cps).loads();
  } catch (e) {
    if (e instanceof JsonDecodeError) {
      let line = 1;
      let lastNl = -1;
      for (let i = 0; i < e.pos && i < cps.length; i++) {
        if (cps[i] === 0x0a) {
          line++;
          lastNl = i;
        }
      }
      const col = lastNl >= 0 ? e.pos - lastNl : e.pos + 1;
      throw new SpecError([issue("", `invalid JSON: ${e.msg} at line ${line} column ${col}`)], line);
    }
    if (e instanceof ValueError) throw new SpecError([issue("", `invalid JSON: ${e.message}`)]);
    throw e;
  }
}

/** Python `str.strip()` whitespace (Unicode White_Space plus the C0 separators). */
const PY_SPACE = /^[\t\n\v\f\r\x1c-\x1f \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/;

/**
 * Decode UTF-8 as Python's `bytes.decode("utf-8-sig")`: a leading byte-order mark is dropped,
 * and a bad byte gives Python's `UnicodeDecodeError.reason`.
 */
function decodeUtf8Sig(bytes: Uint8Array): string {
  let i = 0;
  const n = bytes.length;
  if (n >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) i = 3;
  const cont = (b: number): boolean => (b & 0xc0) === 0x80;
  const out: string[] = [];
  let run: number[] = [];
  const flush = (): void => {
    if (run.length) out.push(String.fromCodePoint(...run));
    run = [];
  };
  while (i < n) {
    const ch = bytes[i]!;
    if (ch < 0x80) {
      run.push(ch);
      i++;
    } else if (ch < 0xc2) {
      throw new UnicodeReason("invalid start byte");
    } else if (ch < 0xe0) {
      if (n - i < 2) throw new UnicodeReason("unexpected end of data");
      if (!cont(bytes[i + 1]!)) throw new UnicodeReason("invalid continuation byte");
      run.push(((ch & 0x1f) << 6) | (bytes[i + 1]! & 0x3f));
      i += 2;
    } else if (ch < 0xf0) {
      if (n - i < 3) {
        if (n - i < 2) throw new UnicodeReason("unexpected end of data");
        const c2 = bytes[i + 1]!;
        if (!cont(c2) || (c2 < 0xa0 ? ch === 0xe0 : ch === 0xed)) throw new UnicodeReason("invalid continuation byte");
        throw new UnicodeReason("unexpected end of data");
      }
      const c2 = bytes[i + 1]!;
      const c3 = bytes[i + 2]!;
      if (!cont(c2) || (c2 < 0xa0 ? ch === 0xe0 : ch === 0xed)) throw new UnicodeReason("invalid continuation byte");
      if (!cont(c3)) throw new UnicodeReason("invalid continuation byte");
      run.push(((ch & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
      i += 3;
    } else if (ch < 0xf5) {
      if (n - i < 4) {
        if (n - i < 2) throw new UnicodeReason("unexpected end of data");
        const c2 = bytes[i + 1]!;
        if (!cont(c2) || (c2 < 0x90 ? ch === 0xf0 : ch === 0xf4)) throw new UnicodeReason("invalid continuation byte");
        if (n - i < 3) throw new UnicodeReason("unexpected end of data");
        if (!cont(bytes[i + 2]!)) throw new UnicodeReason("invalid continuation byte");
        throw new UnicodeReason("unexpected end of data");
      }
      const c2 = bytes[i + 1]!;
      const c3 = bytes[i + 2]!;
      const c4 = bytes[i + 3]!;
      if (!cont(c2) || (c2 < 0x90 ? ch === 0xf0 : ch === 0xf4)) throw new UnicodeReason("invalid continuation byte");
      if (!cont(c3) || !cont(c4)) throw new UnicodeReason("invalid continuation byte");
      run.push(((ch & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f));
      i += 4;
    } else {
      throw new UnicodeReason("invalid start byte");
    }
    if (run.length >= 8192) flush();
  }
  flush();
  return out.join("");
}

class UnicodeReason extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

/** Decode spec `text` (UTF-8 bytes or string). Throws {@link SpecError}. */
export function parseSpec(source: string | Uint8Array): PyValue {
  let text: string;
  if (source instanceof Uint8Array) {
    if (source.length > 4 * MAX_SPEC_CHARS) throw new SpecError([issue("", `spec is over ${MAX_SPEC_CHARS} characters`)]);
    try {
      text = decodeUtf8Sig(source);
    } catch (e) {
      if (e instanceof UnicodeReason) throw new SpecError([issue("", `spec is not UTF-8 text: ${e.reason}`)]);
      throw e;
    }
  } else if (typeof source !== "string") {
    throw new SpecError([issue("", `spec text must be str or bytes, not ${pyTypeName(source)}`)]);
  } else {
    text = source;
  }
  if (text.startsWith("\ufeff")) text = text.slice(1); // a byte-order mark some editors write
  let count = 0;
  for (const _ of text) count++;
  if (count > MAX_SPEC_CHARS) throw new SpecError([issue("", `spec is ${count} characters; the limit is ${MAX_SPEC_CHARS}`)]);
  if (PY_SPACE.test(text)) throw new SpecError([issue("", "spec is empty")]);
  if (!depthOk(text)) throw new SpecError([issue("", `spec nests deeper than ${MAX_DEPTH} levels`)]);
  return loads(text);
}
