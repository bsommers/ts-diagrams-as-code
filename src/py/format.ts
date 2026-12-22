/**
 * Python-compatible number semantics.
 *
 * The TypeScript port must produce the same bytes as the Python reference
 * implementation. JavaScript and Python disagree in a few places that matter
 * for SVG output:
 *
 * - `round(x, n)` in Python rounds the *exact* binary value and breaks exact
 *   ties to even (`round(0.125, 2) == 0.12`); `Number.prototype.toFixed`
 *   breaks ties upward (`(0.125).toFixed(2) == "0.13"`).
 * - `repr(float)` switches to exponent notation below 1e-4 and from 1e16
 *   (`1e-05`, `1e+16`); JavaScript switches at 1e-7 and 1e21 (`1e-7`).
 * - `str(2.0)` is `"2.0"` in Python but `String(2)` is `"2"`: Python keeps the
 *   int/float distinction, JavaScript has one number type. Where Python output
 *   interpolates a float directly (an f-string without a format spec), use
 *   {@link pyStr} with `isFloat = true`.
 * - `//` and `%` floor toward negative infinity in Python.
 * - `sum()` of floats uses Neumaier compensated summation since Python 3.12.
 *
 * Every function here is checked against values recorded from CPython in
 * `conformance/units/py_format.json`.
 */

/** The exact decimal expansion of a finite double, as sign, integer digits and fraction digits. */
function exactDecimal(x: number): { neg: boolean; int: string; frac: string } {
  const neg = x < 0 || Object.is(x, -0);
  const ax = Math.abs(x);
  let text: string;
  if (ax < 1e21) {
    // toFixed(100) is exact for every double below 1e21 whose expansion fits;
    // values that need more than 100 fraction digits cannot be exact ties at
    // the precisions we round to, so truncation does not change the answer.
    text = ax.toFixed(100);
  } else {
    text = BigInt(ax).toString() + ".0";
  }
  const dot = text.indexOf(".");
  const int = text.slice(0, dot);
  const frac = text.slice(dot + 1).replace(/0+$/, "");
  return { neg, int, frac };
}

/** Increment a string of decimal digits by one unit in the last place. */
function incrementDigits(digits: string): string {
  const arr = digits.split("");
  let i = arr.length - 1;
  while (i >= 0) {
    if (arr[i] === "9") {
      arr[i] = "0";
      i--;
    } else {
      arr[i] = String.fromCharCode(arr[i]!.charCodeAt(0) + 1);
      return arr.join("");
    }
  }
  return "1" + arr.join("");
}

/**
 * The exact value of `x` rounded half-to-even at `ndigits` fraction digits,
 * as decimal text with exactly `max(ndigits, 0)` fraction digits (sign kept,
 * including for a result of zero).
 */
function roundDecimalText(x: number, ndigits: number): string {
  const { neg, int, frac } = exactDecimal(x);
  if (ndigits < 0) {
    // Round to tens, hundreds, ... : treat as rounding the integer part.
    const shift = -ndigits;
    const digits = int.padStart(shift + 1, "0");
    const keep = digits.slice(0, digits.length - shift);
    const rest = digits.slice(digits.length - shift) + frac;
    let kept = keep;
    if (roundsUp(keep, rest)) kept = incrementDigits(keep);
    const value = kept.replace(/^0+(?=\d)/, "") + "0".repeat(shift);
    return (neg ? "-" : "") + value;
  }
  const fracPadded = frac.padEnd(ndigits, "0");
  const keep = int + fracPadded.slice(0, ndigits);
  const rest = fracPadded.slice(ndigits);
  let kept = keep;
  if (roundsUp(keep, rest)) kept = incrementDigits(keep);
  // Restore the decimal point: the fraction is the last ndigits digits.
  const intLen = kept.length - ndigits;
  const intPart = kept.slice(0, intLen).replace(/^0+(?=\d)/, "") || "0";
  const fracPart = kept.slice(intLen);
  return (neg ? "-" : "") + intPart + (ndigits > 0 ? "." + fracPart : "");
}

/** Whether the digits `rest` after `keep` round `keep` up, ties to even. */
function roundsUp(keep: string, rest: string): boolean {
  if (rest.length === 0) return false;
  const first = rest.charCodeAt(0) - 48;
  if (first > 5) return true;
  if (first < 5) return false;
  if (/[1-9]/.test(rest.slice(1))) return true;
  const last = keep.length ? keep.charCodeAt(keep.length - 1) - 48 : 0;
  return last % 2 === 1;
}

/** Python `round(x, ndigits)` for a float `x`; with no `ndigits`, `round(x)` (an integer). */
export function pyRound(x: number, ndigits?: number): number {
  if (!Number.isFinite(x)) {
    if (ndigits === undefined) throw new RangeError("cannot convert float NaN or infinity to integer");
    return x;
  }
  const n = ndigits ?? 0;
  if (n > 330) return x;
  const text = roundDecimalText(x, n);
  const value = Number(text);
  // round() keeps the sign of zero for floats: round(-0.0001, 3) == -0.0.
  if (value === 0) return ndigits === undefined ? 0 : text.startsWith("-") ? -0 : 0;
  return value;
}

/** Python `f"{x:.{digits}f}"` for a float `x`. */
export function pyFormatFixed(x: number, digits: number): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  return roundDecimalText(x, digits);
}

const dv = new DataView(new ArrayBuffer(8));

/** The exact decimal digits of a finite `x > 0`: `x = 0.d1d2d3... * 10**(exp + 1)`, `digits[0] != "0"`. */
function exactDigits(x: number): { digits: string; exp: number } {
  dv.setFloat64(0, x);
  const hi = dv.getUint32(0);
  const lo = dv.getUint32(4);
  const biased = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  const m = biased === 0 ? frac : frac | (1n << 52n);
  const e = biased === 0 ? -1074 : biased - 1075;
  if (e >= 0) {
    const s = (m << BigInt(e)).toString();
    return { digits: s, exp: s.length - 1 };
  }
  const k = -e;
  const s = (m * 5n ** BigInt(k)).toString();
  return { digits: s, exp: s.length - 1 - k };
}

/**
 * Python `format(x, f".{precision}g")` for a float `x` (and `f"{x:g}"` with the default of six
 * significant digits): exact decimal value rounded half to even, trailing zeros dropped,
 * exponent form below 1e-4 and from 10**precision. A precision of 0 means 1, as in Python.
 */
export function pyFormatG(x: number, precision = 6): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  const prec = precision === 0 ? 1 : precision;
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const sign = x < 0 ? "-" : "";
  let { digits, exp } = exactDigits(Math.abs(x));
  if (digits.length > prec) {
    const keep = digits.slice(0, prec);
    const rest = digits.slice(prec);
    digits = roundsUp(keep, rest) ? incrementDigits(keep) : keep;
    if (digits.length > prec) {
      digits = digits.slice(0, prec);
      exp += 1;
    }
  }
  digits = digits.replace(/0+$/, "") || "0";
  if (exp < -4 || exp >= prec) {
    const frac = digits.slice(1);
    const ae = Math.abs(exp);
    return sign + digits[0] + (frac ? "." + frac : "") + "e" + (exp < 0 ? "-" : "+") + (ae < 10 ? "0" : "") + ae;
  }
  if (exp >= 0) {
    const ip = digits.slice(0, exp + 1).padEnd(exp + 1, "0");
    const fp = digits.slice(exp + 1);
    return sign + ip + (fp ? "." + fp : "");
  }
  return sign + "0." + "0".repeat(-exp - 1) + digits;
}

/** Python `f"{x:+.{precision}g}"`: a sign is always written. */
export function pyFormatGSigned(x: number, precision = 6): string {
  const s = pyFormatG(x, precision);
  return s.startsWith("-") ? s : "+" + s;
}

/** Python `f"{x:+.{digits}f}"`: a sign is always written. */
export function pyFormatFixedSigned(x: number, digits: number): string {
  const s = pyFormatFixed(x, digits);
  return s.startsWith("-") ? s : "+" + s;
}

/** Insert thousands separators into the integer part of a formatted decimal. */
function groupThousands(s: string): string {
  const neg = s.startsWith("-");
  const body = neg ? s.slice(1) : s;
  const dot = body.indexOf(".");
  const int = dot < 0 ? body : body.slice(0, dot);
  if (!/^\d+$/.test(int)) return s;
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + grouped + (dot < 0 ? "" : body.slice(dot));
}

/** Python `f"{x:,.{digits}f}"` for a float `x`. */
export function pyFormatThousands(x: number, digits: number): string {
  return groupThousands(pyFormatFixed(x, digits));
}

/** Python `f"{n:,}"` for an int (pass a `bigint` beyond 2**53). */
export function pyFormatThousandsInt(n: number | bigint): string {
  if (typeof n === "number" && !Number.isInteger(n)) throw new TypeError(`pyFormatThousandsInt: ${n} is not an integer`);
  return groupThousands(BigInt(n).toString());
}

/** Python `repr(x)` (equivalently `str(x)`) for a float `x`. */
export function pyRepr(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (x === Infinity) return "inf";
  if (x === -Infinity) return "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  // Shortest round-trip digits, from JavaScript's exponential form.
  const exp = x.toExponential(); // e.g. "-1.2345e-5"
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(exp);
  if (!m) throw new Error(`unexpected exponential form ${exp}`);
  const sign = m[1]!;
  const digits = m[2]! + (m[3] ?? "");
  const e = Number(m[4]); // decimal exponent of the first digit
  // CPython float_repr_style 'short': repr uses 'r' format, which switches to
  // exponent notation when the exponent is < -4 or >= 16.
  if (e < -4 || e >= 16) {
    const mant = digits.length > 1 ? digits[0] + "." + digits.slice(1) : digits;
    const es = e < 0 ? "-" + String(-e).padStart(2, "0") : "+" + String(e).padStart(2, "0");
    return sign + mant + "e" + es;
  }
  if (e >= 0) {
    if (digits.length <= e + 1) {
      return sign + digits + "0".repeat(e + 1 - digits.length) + ".0";
    }
    return sign + digits.slice(0, e + 1) + "." + digits.slice(e + 1);
  }
  return sign + "0." + "0".repeat(-e - 1) + digits;
}

/**
 * Python `str(x)`: a float prints with a fraction (`"2.0"`), an int without
 * (`"2"`). TypeScript cannot tell the two apart, so the caller says which
 * type the Python code had at that point.
 */
export function pyStr(x: number, isFloat: boolean): string {
  if (!isFloat) {
    if (!Number.isInteger(x)) throw new TypeError(`pyStr: ${x} is not an integer`);
    return Object.is(x, -0) ? "0" : BigInt(x).toString();
  }
  return pyRepr(x);
}

/** Python `int(x)` for a float: truncation toward zero. */
export function pyInt(x: number): number {
  if (!Number.isFinite(x)) throw new RangeError("cannot convert float NaN or infinity to integer");
  const t = Math.trunc(x);
  return t === 0 ? 0 : t;
}

/** CPython `float_divmod`: `(a // b, a % b)` for floats, signs of zero included. */
export function pyDivmod(a: number, b: number): [number, number] {
  if (b === 0) throw new RangeError("float divmod()");
  let mod = a % b; // C fmod
  let div = (a - mod) / b;
  if (mod !== 0) {
    if (b < 0 !== mod < 0) {
      mod += b;
      div -= 1.0;
    }
  } else {
    mod = b < 0 ? -0 : 0;
  }
  let floordiv: number;
  if (div !== 0) {
    floordiv = Math.floor(div);
    if (div - floordiv > 0.5) floordiv += 1.0;
  } else {
    floordiv = a / b < 0 || Object.is(a / b, -0) ? -0 : 0;
  }
  return [floordiv, mod];
}

/** Python `a // b` for floats. */
export function pyFloorDiv(a: number, b: number): number {
  return pyDivmod(a, b)[0];
}

/** Python `a % b` for floats: the result takes the sign of `b`. */
export function pyMod(a: number, b: number): number {
  return pyDivmod(a, b)[1];
}

/** Python 3.12+ `sum()` of floats (Neumaier compensated summation), `start` defaults to 0. */
export function pySum(values: Iterable<number>, start = 0): number {
  let f = start;
  let c = 0;
  for (const x of values) {
    const t = f + x;
    if (Math.abs(f) >= Math.abs(x)) c += f - t + x;
    else c += x - t + f;
    f = t;
  }
  if (c !== 0 && Number.isFinite(c)) f += c;
  return f;
}

/**
 * The SVG number formatter of `renderer_svg._num`: rounded to three places,
 * printed without a trailing `.0`.
 */
export function svgNum(value: number): string {
  const n = pyRound(value, 3);
  return Number.isInteger(n) ? pyStr(n === 0 ? 0 : n, false) : pyRepr(n);
}

/** Python `min(a, b, ...)`: keeps the first of equal values (so `min(0.0, -0.0)` is `0.0`). */
export function pyMin(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! < r) r = xs[i]!;
  return r;
}

/** Python `max(a, b, ...)`: keeps the first of equal values. */
export function pyMax(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > r) r = xs[i]!;
  return r;
}
