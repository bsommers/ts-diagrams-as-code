/**
 * CPython 3.13 `math` semantics on Linux/glibc, reproduced bit for bit without libm.
 *
 * - `pyHypot` is a port of `vector_norm` from CPython's Modules/mathmodule.c (3.13).
 *   CPython is distributed under the PSF License Agreement (Python Software Foundation
 *   License Version 2); the algorithm (Dekker double-double squares, scaling and the
 *   final differential correction) is reproduced here from that source.
 * - The transcendental functions (`sin`, `cos`, `tan`, `atan2`, `exp`, `log`, `log10`,
 *   `erf`, `pow`) are original code: they are evaluated with BigInt fixed point
 *   arithmetic at more than 100 bits and rounded to nearest even, retrying at higher
 *   precision when the result sits too close to a rounding boundary (Ziv's strategy).
 *   glibc's results are correctly rounded in all but very rare cases, so these agree
 *   with CPython on effectively every input. No glibc code is used.
 *
 * Exceptional inputs: where CPython raises (domain errors, overflow, 0 ** negative,
 * negative ** non-integer which becomes complex), these return the IEEE value
 * (NaN, Infinity) instead of throwing.
 */

// ---------------------------------------------------------------------------
// hypot: CPython vector_norm
// ---------------------------------------------------------------------------

const DBL_MIN = 2.2250738585072014e-308;
const f64 = new DataView(new ArrayBuffer(8));

/** Exponent `e` such that `x = m * 2**e` with `0.5 <= m < 1` (C `frexp`), for finite x > 0. */
function frexpExp(x: number): number {
  f64.setFloat64(0, x);
  const biased = (f64.getUint32(0) >>> 20) & 0x7ff;
  if (biased === 0) {
    f64.setFloat64(0, x * 18014398509481984.0); // 2**54
    return ((f64.getUint32(0) >>> 20) & 0x7ff) - 1022 - 54;
  }
  return biased - 1022;
}

function dlSplit(x: number): [number, number] {
  const t = x * 134217729.0; // 2**27 + 1
  const hi = t - (t - x);
  return [hi, x - hi];
}

function dlMul(x: number, y: number): [number, number] {
  const [xh, xl] = dlSplit(x);
  const [yh, yl] = dlSplit(y);
  const p = xh * yh;
  const q = xh * yl + xl * yh;
  const z = p + q;
  const zz = p - z + q + xl * yl;
  return [z, zz];
}

function dlFastSum(a: number, b: number): [number, number] {
  const x = a + b;
  const y = a - x + b;
  return [x, y];
}

function vectorNorm(vec: number[], max: number, foundNan: boolean): number {
  const n = vec.length;
  if (max === Infinity) return max;
  if (foundNan) return NaN;
  if (max === 0 || n <= 1) return max;
  const maxE = frexpExp(max);
  if (maxE < -1023) {
    const scaled = vec.map((v) => v / DBL_MIN);
    return DBL_MIN * vectorNorm(scaled, max / DBL_MIN, foundNan);
  }
  const scale = 2 ** -maxE;
  let csum = 1.0;
  let frac1 = 0.0;
  let frac2 = 0.0;
  for (let i = 0; i < n; i++) {
    const x = vec[i] * scale;
    const pr = dlMul(x, x);
    const sm = dlFastSum(csum, pr[0]);
    csum = sm[0];
    frac1 += pr[1];
    frac2 += sm[1];
  }
  let h = Math.sqrt(csum - 1.0 + (frac1 + frac2));
  const pr = dlMul(-h, h);
  const sm = dlFastSum(csum, pr[0]);
  csum = sm[0];
  frac1 += pr[1];
  frac2 += sm[1];
  const x = csum - 1.0 + (frac1 + frac2);
  h += x / (2.0 * h);
  return h / scale;
}

/** `math.hypot(*coords)`. */
export function pyHypot(...coords: number[]): number {
  const vec: number[] = new Array(coords.length);
  let max = 0.0;
  let foundNan = false;
  for (let i = 0; i < coords.length; i++) {
    let x = coords[i];
    if (x !== x) foundNan = true;
    x = Math.abs(x);
    vec[i] = x;
    if (x > max) max = x;
  }
  return vectorNorm(vec, max, foundNan);
}

// ---------------------------------------------------------------------------
// BigInt helpers: exact decomposition, correct rounding, fixed point constants
// ---------------------------------------------------------------------------

const B = BigInt;

/** Bit length of a non-negative bigint. */
function bitLen(n: bigint): number {
  if (n === 0n) return 0;
  const s = n.toString(16);
  return (s.length - 1) * 4 + (32 - Math.clz32(parseInt(s[0], 16)));
}

/** `|x| = m * 2**e` for finite nonzero x. */
function decompose(x: number): [bigint, number] {
  f64.setFloat64(0, Math.abs(x));
  const hi = f64.getUint32(0);
  const lo = f64.getUint32(4);
  const biased = (hi >>> 20) & 0x7ff;
  const frac = (B(hi & 0xfffff) << 32n) | B(lo);
  if (biased === 0) return [frac, -1074];
  return [frac | (1n << 52n), biased - 1075];
}

/** `num * 2**exp` rounded to the nearest double (ties to even), with subnormals and overflow. */
function toDouble(num: bigint, exp: number): number {
  if (num === 0n) return 0;
  const neg = num < 0n;
  if (neg) num = -num;
  const len = bitLen(num);
  const lsb = Math.max(len - 1 + exp - 52, -1074);
  if (lsb > 1023) return neg ? -Infinity : Infinity;
  const shift = lsb - exp;
  let q: bigint;
  if (shift <= 0) {
    q = num << B(-shift);
  } else {
    const sh = B(shift);
    q = num >> sh;
    const rem = num - (q << sh);
    const half = 1n << (sh - 1n);
    if (rem > half || (rem === half && (q & 1n) === 1n)) q += 1n;
  }
  let r = Number(q);
  if (lsb < -1000) r = r * 2 ** (lsb + 100) * 2 ** -100;
  else r = r * 2 ** lsb;
  return neg ? -r : r;
}

function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << B((bitLen(n) + 1) >> 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

function floorDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}

/** Fixed point product, truncated toward zero (so that series terms reach exactly 0). */
function mulF(a: bigint, b: bigint, F: number): bigint {
  const p = a * b;
  return p >= 0n ? p >> B(F) : -(-p >> B(F));
}

/** Try rounding `v * 2**exp` with absolute error below `2**errBits * 2**exp`. */
function decide(v: bigint, exp: number, errBits: number): number | undefined {
  const E = 1n << B(errBits);
  const lo = toDouble(v - E, exp);
  const hi = toDouble(v + E, exp);
  return lo === hi ? lo : undefined;
}

/** Ziv loop: `fn(P)` returns a value (or undefined to ask for more precision). */
function ziv(fn: (P: number) => number | { approx: number } | undefined): number {
  let last = 0;
  for (let P = 96; P <= 3072; P *= 2) {
    const r = fn(P);
    if (typeof r === "number") return r;
    if (r !== undefined) last = r.approx;
  }
  return last;
}

// pi and ln 2 as fixed point, cached at the highest precision requested.
let piBits = 0;
let piVal = 0n;
function atanInv(n: bigint, g: number): bigint {
  const n2 = n * n;
  let term = (1n << B(g)) / n;
  let sum = term;
  for (let k = 1; term !== 0n; k++) {
    term /= n2;
    const t = term / B(2 * k + 1);
    sum += k % 2 === 1 ? -t : t;
  }
  return sum;
}
/** pi * 2**bits, truncated. */
function piFixed(bits: number): bigint {
  if (piBits < bits) {
    const g = Math.max(bits + 40, 1400);
    piVal = 16n * atanInv(5n, g) - 4n * atanInv(239n, g);
    piBits = g;
  }
  return piVal >> B(piBits - bits);
}
let ln2Bits = 0;
let ln2Val = 0n;
/** ln 2 * 2**bits, truncated. */
function ln2Fixed(bits: number): bigint {
  if (ln2Bits < bits) {
    const g = Math.max(bits + 40, 512);
    const one = 1n << B(g);
    const n2 = 9n;
    let pw = one / 3n;
    let sum = pw;
    for (let k = 1; pw !== 0n; k++) {
      pw /= n2;
      sum += pw / B(2 * k + 1);
    }
    ln2Val = 2n * sum;
    ln2Bits = g;
  }
  return ln2Val >> B(ln2Bits - bits);
}

/** ln(m * 2**e) * 2**F for m > 0 (error well below 2**16 units). */
function lnFixed(m: bigint, e: number, F: number): bigint {
  const lb = bitLen(m);
  let k = lb + e;
  let f = lb <= F ? m << B(F - lb) : m >> B(lb - F); // f in [0.5, 1)
  const one = 1n << B(F);
  if (f * f < 1n << B(2 * F - 1)) {
    f <<= 1n;
    k -= 1;
  }
  const s = ((f - one) << B(F)) / (f + one);
  const s2 = mulF(s, s, F);
  let pw = s;
  let sum = s;
  for (let j = 1; pw !== 0n; j++) {
    pw = mulF(pw, s2, F);
    sum += pw / B(2 * j + 1);
  }
  return B(k) * ln2Fixed(F) + 2n * sum;
}

/**
 * exp(X / 2**F) as [v, k, G]: value = v * 2**(k - G), G = F + 24, v in about [0.7, 1.42] * 2**G.
 * Absolute error of v is below 2**12 units.
 */
function expFixed(X: bigint, F: number): [bigint, number, number] {
  const G = F + 24;
  const XG = X << 24n;
  const LN2 = ln2Fixed(G);
  const k = floorDiv(XG + (LN2 >> 1n), LN2);
  const r = XG - k * LN2;
  const s = r >> 8n;
  const one = 1n << B(G);
  let term = one;
  let sum = one;
  for (let n = 1; term !== 0n; n++) {
    term = mulF(term, s, G) / B(n);
    sum += term;
  }
  for (let i = 0; i < 8; i++) sum = mulF(sum, sum, G);
  return [sum, Number(k), G];
}

// ---------------------------------------------------------------------------
// sin, cos, tan
// ---------------------------------------------------------------------------

function sinSeries(r: bigint, F: number): bigint {
  const r2 = mulF(r, r, F);
  let term = r;
  let sum = r;
  for (let n = 1; term !== 0n; n++) {
    term = -mulF(term, r2, F) / B((2 * n) * (2 * n + 1));
    sum += term;
  }
  return sum;
}

function cosSeries(r: bigint, F: number): bigint {
  const r2 = mulF(r, r, F);
  let term = 1n << B(F);
  let sum = term;
  for (let n = 1; term !== 0n; n++) {
    term = -mulF(term, r2, F) / B((2 * n - 1) * (2 * n));
    sum += term;
  }
  return sum;
}

/** kind 0 = sin, 1 = cos, 2 = tan. */
function trig(x: number, kind: 0 | 1 | 2): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  if (x === 0) return kind === 1 ? 1 : x;
  const neg = x < 0;
  const [m, e] = decompose(x);
  const ex = bitLen(m) + e;
  return ziv((P) => {
    const F = P + 80 + Math.abs(ex);
    const extra = Math.max(0, ex) + 10;
    const G = F + extra;
    const sh = e + G;
    const XG = sh >= 0 ? m << B(sh) : m >> B(-sh);
    const PI2 = piFixed(G) >> 1n;
    const k = (XG + (PI2 >> 1n)) / PI2;
    const r = (XG - k * PI2) >> B(extra);
    const q = Number(k & 3n);
    let v: bigint;
    let errBits = 12;
    if (kind === 2) {
      const S = sinSeries(r, F);
      const C = cosSeries(r, F);
      v = q % 2 === 0 ? (S << B(F)) / C : -((C << B(F)) / S);
      errBits = 84;
    } else if (kind === 0) {
      if (q % 2 === 0) v = sinSeries(r, F);
      else v = cosSeries(r, F);
      if (q >= 2) v = -v;
    } else {
      if (q % 2 === 0) v = cosSeries(r, F);
      else v = sinSeries(r, F);
      if (q === 1 || q === 2) v = -v;
    }
    if (kind !== 1 && neg) v = -v;
    return decide(v, -F, errBits);
  });
}

export function pySin(x: number): number {
  return trig(x, 0);
}
export function pyCos(x: number): number {
  return trig(x, 1);
}
export function pyTan(x: number): number {
  return trig(x, 2);
}

// ---------------------------------------------------------------------------
// atan2
// ---------------------------------------------------------------------------

/** atan(t / 2**F) * 2**F for a fixed point `t` in [0, 1]: three argument halvings, then the Taylor series. */
function atanFixed(t: bigint, F: number): bigint {
  const one = 1n << B(F);
  const one2 = 1n << B(2 * F);
  for (let i = 0; i < 3; i++) t = (t << B(F)) / (one + isqrt(one2 + t * t));
  const t2 = mulF(t, t, F);
  let pw = t;
  let sum = t;
  for (let j = 1; pw !== 0n; j++) {
    pw = -mulF(pw, t2, F);
    sum += pw / B(2 * j + 1);
  }
  return sum << 3n;
}

export function pyAtan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN;
  const ySign = y < 0 || Object.is(y, -0) ? -1 : 1;
  const xNeg = x < 0 || Object.is(x, -0);
  if (y === Infinity || y === -Infinity) {
    if (x === Infinity) return ySign * (Math.PI / 4);
    if (x === -Infinity) return ySign * 2.356194490192345;
    return ySign * (Math.PI / 2);
  }
  if (x === Infinity) return ySign < 0 ? -0 : 0;
  if (x === -Infinity) return ySign * Math.PI;
  if (y === 0) return xNeg ? ySign * Math.PI : y;
  if (x === 0) return ySign * (Math.PI / 2);
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const swap = ay > ax;
  const [ma, ea] = decompose(swap ? ax : ay);
  const [mb, eb] = decompose(swap ? ay : ax);
  const T = Math.max(0, bitLen(mb) + eb - (bitLen(ma) + ea));
  return ziv((P) => {
    const F = P + 80 + T;
    const one = 1n << B(F);
    const one2 = 1n << B(2 * F);
    let theta = atanFixed((ma << B(F + ea - eb)) / mb, F);
    if (swap) theta = (piFixed(F) >> 1n) - theta;
    if (xNeg) theta = piFixed(F) - theta;
    if (ySign < 0) theta = -theta;
    return decide(theta, -F, 10);
  });
}

// ---------------------------------------------------------------------------
// asin, acos
// ---------------------------------------------------------------------------

/**
 * `asin` (kind 0) or `acos` (kind 1) of `|x|` as `theta * 2**-F`, for 0 < |x| < 1, from
 * `atan(a / b)` with `a = |x|` and `b = sqrt(1 - x**2)`, both exact enough in fixed point.
 */
function arcFixed(m: bigint, e: number, F: number, kind: 0 | 1): bigint {
  const sh = e + F;
  const X = sh >= 0 ? m << B(sh) : m >> B(-sh);
  const Bf = isqrt((1n << B(2 * F)) - X * X);
  const halfPi = piFixed(F) >> 1n;
  // asin = atan(X / Bf), acos = atan(Bf / X); take the ratio that is at most 1.
  const xSmall = X <= Bf;
  const ratio = xSmall ? (X << B(F)) / Bf : (Bf << B(F)) / X;
  const at = atanFixed(ratio, F);
  const asinV = xSmall ? at : halfPi - at;
  return kind === 0 ? asinV : halfPi - asinV;
}

function arc(x: number, kind: 0 | 1): number {
  if (x !== x) return NaN;
  const ax = Math.abs(x);
  if (ax > 1) return NaN;
  if (kind === 0) {
    if (x === 0) return x;
    if (ax === 1) return x * (Math.PI / 2);
    if (ax < 7.450580596923828e-9) return x; // 2**-27: x + x**3/6 rounds back to x
  } else {
    if (x === 1) return 0;
    if (x === -1) return Math.PI;
    if (x === 0) return Math.PI / 2;
  }
  const [m, e] = decompose(ax);
  return ziv((P) => {
    const F = P + 80;
    const v = arcFixed(m, e, F, kind);
    if (kind === 0) return decide(x < 0 ? -v : v, -F, 12);
    return decide(x < 0 ? piFixed(F) - v : v, -F, 12);
  });
}

export function pyAsin(x: number): number {
  return arc(x, 0);
}

export function pyAcos(x: number): number {
  return arc(x, 1);
}

// ---------------------------------------------------------------------------
// exp, log, log10
// ---------------------------------------------------------------------------

export function pyExp(x: number): number {
  if (x !== x) return NaN;
  if (x === 0) return 1;
  if (x > 710) return Infinity;
  if (x < -750) return 0;
  const [m, e] = decompose(x);
  return ziv((P) => {
    const F = P + 80;
    const sh = e + F;
    let X = sh >= 0 ? m << B(sh) : m >> B(-sh);
    if (x < 0) X = -X;
    const [v, k, G] = expFixed(X, F);
    return decide(v, k - G, 14);
  });
}

function lnPositive(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  if (x === 1) return 0;
  const [m, e] = decompose(x);
  return ziv((P) => {
    const F = P + 80;
    let v = lnFixed(m, e, F);
    return decide(v, -F, 18);
  });
}

/**
 * `math.log10`: libm log10 is the classic fdlibm formula (Sun, freely redistributable):
 * `n * log10(2)` (split in two parts) plus `log10(e) * log(x / 2**n)`, evaluated in doubles
 * around a correctly rounded `log`. This reproduces glibc's last-bit behaviour, which is
 * not correctly rounded (notably near x = 1).
 */
export function pyLog10(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  const ivln10 = 4.34294481903251816668e-1;
  const log10_2hi = 3.01029995663611771306e-1;
  const log10_2lo = 3.69423907715893078616e-13;
  let k = 0;
  let xx = x;
  f64.setFloat64(0, xx);
  let hx = f64.getInt32(0);
  if (hx < 0x00100000) {
    k -= 54;
    xx *= 1.8014398509481984e16;
    f64.setFloat64(0, xx);
    hx = f64.getInt32(0);
  }
  if (hx === 0x3ff00000 && f64.getUint32(4) === 0) return 0;
  k += (hx >> 20) - 1023;
  const i = k < 0 ? 1 : 0;
  f64.setInt32(0, (hx & 0x000fffff) | ((0x3ff - i) << 20));
  const xr = f64.getFloat64(0);
  const y = k + i;
  const z = y * log10_2lo + ivln10 * lnPositive(xr);
  return z + y * log10_2hi;
}

/** `math.log(x)` or `math.log(x, base)`; with a base, CPython computes `log(x) / log(base)`. */
export function pyLog(x: number, base?: number): number {
  const num = lnPositive(x);
  if (base === undefined) return num;
  return num / lnPositive(base);
}

// ---------------------------------------------------------------------------
// erf
// ---------------------------------------------------------------------------

export function pyErf(x: number): number {
  if (x !== x) return NaN;
  if (x === 0) return x;
  const neg = x < 0;
  const ax = Math.abs(x);
  if (ax >= 6) return neg ? -1 : 1;
  const [m, e] = decompose(ax);
  const ex = bitLen(m) + e;
  return ziv((P) => {
    const F = P + 80 + Math.abs(ex);
    const sh = e + F;
    const X = sh >= 0 ? m << B(sh) : m >> B(-sh);
    const X2 = mulF(X, X, F);
    let t = X;
    let sum = X;
    for (let n = 1; t !== 0n; n++) {
      t = (mulF(t, X2, F) << 1n) / B(2 * n + 1);
      sum += t;
    }
    const [vG, k] = expFixed(-X2, F);
    const sqrtPi = isqrt(piFixed(F) << B(F));
    const c = (1n << B(2 * F + 1)) / sqrtPi;
    let v = mulF(mulF(c, sum, F), vG >> 24n, F);
    if (neg) v = -v;
    return decide(v, k - F, 14);
  });
}

/** `erfc(x) = 1 - erf(x)`, with the working precision raised so the cancellation near `x = 27` is covered. */
export function pyErfc(x: number): number {
  if (x !== x) return NaN;
  if (x === 0) return 1;
  const neg = x < 0;
  const ax = Math.abs(x);
  if (ax >= 28) return neg ? 2 : 0;
  if (neg && ax >= 6) return 2;
  const [m, e] = decompose(ax);
  const ex = bitLen(m) + e;
  const cancel = Math.ceil(1.4427 * ax * ax) + 16;
  return ziv((P) => {
    const F = P + 80 + cancel + Math.abs(ex);
    const sh = e + F;
    const X = sh >= 0 ? m << B(sh) : m >> B(-sh);
    const X2 = mulF(X, X, F);
    let t = X;
    let sum = X;
    for (let n = 1; t !== 0n; n++) {
      t = (mulF(t, X2, F) << 1n) / B(2 * n + 1);
      sum += t;
    }
    const [vG, k] = expFixed(-X2, F);
    const sqrtPi = isqrt(piFixed(F) << B(F));
    const c = (1n << B(2 * F + 1)) / sqrtPi;
    const v = mulF(mulF(c, sum, F), vG >> 24n, F); // erf(|x|) = v * 2**(k - F)
    const erfF = k >= 0 ? v << B(k) : v >> B(-k);
    const one = 1n << B(F);
    return decide(neg ? one + erfF : one - erfF, -F, 24);
  });
}

// ---------------------------------------------------------------------------
// pow
// ---------------------------------------------------------------------------

function isOddInt(y: number): boolean {
  return Number.isInteger(y) && Math.abs(y) < 9007199254740992 && y % 2 !== 0;
}

/** Python `x ** y` for floats (CPython `float_pow`; complex results become NaN). */
export function pyPow(x: number, y: number): number {
  if (y === 0) return 1;
  if (x !== x) return NaN;
  if (y !== y) return x === 1 ? 1 : NaN;
  if (y === Infinity || y === -Infinity) {
    const ax = Math.abs(x);
    if (ax === 1) return 1;
    return (y > 0) === ax > 1 ? Infinity : 0;
  }
  const yOdd = isOddInt(y);
  if (x === Infinity || x === -Infinity) {
    if (x > 0) return y > 0 ? Infinity : 0;
    if (y > 0) return yOdd ? -Infinity : Infinity;
    return yOdd ? -0 : 0;
  }
  if (x === 0) {
    const negz = Object.is(x, -0) && yOdd;
    if (y > 0) return negz ? -0 : 0;
    return negz ? -Infinity : Infinity;
  }
  if (x < 0 && !Number.isInteger(y)) return NaN;
  const neg = x < 0 && yOdd;
  const ax = Math.abs(x);
  if (ax === 1) return neg ? -1 : 1;
  const est = y * Math.log(ax);
  if (est > 720) return neg ? -Infinity : Infinity;
  if (est < -760) return neg ? -0 : 0;
  const [m, e] = decompose(ax);
  let r: number;
  if (Number.isInteger(y) && Math.abs(y) <= 64) {
    // exact integer power, rounded once
    const n = Math.abs(y);
    const num = m ** B(n);
    const e2 = e * n;
    if (y > 0) {
      r = toDouble(num, e2);
    } else {
      const S = bitLen(num) + 80;
      const q = (1n << B(S)) / num;
      const sticky = (1n << B(S)) % num !== 0n ? 1n : 0n;
      r = toDouble((q << 1n) | sticky, -S - 1 - e2);
    }
  } else {
    const [my, ey0] = decompose(y);
    const mys = y < 0 ? -my : my;
    r = ziv((P) => {
      const F = P + 160;
      const L = lnFixed(m, e, F);
      let T = L * mys;
      T = ey0 >= 0 ? T << B(ey0) : T >> B(-ey0);
      const [v, k, G] = expFixed(T, F);
      return decide(v, k - G, 116);
    });
  }
  return neg ? -r : r;
}

// ---------------------------------------------------------------------------
// exact helpers
// ---------------------------------------------------------------------------

/** `math.radians`: `x * (pi / 180)`. */
export function pyRadians(x: number): number {
  return x * (Math.PI / 180.0);
}
/** `math.degrees`: `x * (180 / pi)`. */
export function pyDegrees(x: number): number {
  return x * (180.0 / Math.PI);
}
/** `math.isclose` with Python's defaults. */
export function pyIsClose(a: number, b: number, relTol = 1e-9, absTol = 0.0): boolean {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(b - a);
  return diff <= Math.abs(relTol * b) || diff <= Math.abs(relTol * a) || diff <= absTol;
}
