/**
 * Python's `format(x, ".<prec>g")` (and the default `:g`, precision 6) for the example scripts, which
 * the core library only has as a private helper. Not an example itself.
 */
export function fmtG(v: number, prec = 6): string {
  if (Number.isNaN(v)) return "nan";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (prec === 0) prec = 1;
  if (v === 0) return Object.is(v, -0) ? "-0" : "0";
  const neg = v < 0;
  const m = /^(\d)\.(\d+)e([+-]\d+)$/.exec(Math.abs(v).toExponential(60));
  if (!m) throw new Error("unexpected exponential form");
  let digits = m[1]! + m[2]!;
  let exp = Number(m[3]);
  const rest = digits.slice(prec);
  digits = digits.slice(0, prec);
  const lastOdd = (digits.charCodeAt(prec - 1) - 48) % 2 === 1;
  const up = rest[0]! > "5" || (rest[0] === "5" && (/[1-9]/.test(rest.slice(1)) || lastOdd));
  if (up) {
    digits = (BigInt(digits) + 1n).toString();
    if (digits.length > prec) {
      digits = digits.slice(0, prec);
      exp += 1;
    }
  }
  let body: string;
  if (exp < -4 || exp >= prec) {
    const frac = digits.slice(1).replace(/0+$/, "");
    const ae = Math.abs(exp);
    body = digits[0]! + (frac ? "." + frac : "") + "e" + (exp < 0 ? "-" : "+") + (ae < 10 ? "0" : "") + ae;
  } else if (exp >= 0) {
    const ip = digits.slice(0, exp + 1);
    const frac = digits.slice(exp + 1).replace(/0+$/, "");
    body = ip + (frac ? "." + frac : "");
  } else {
    const frac = ("0".repeat(-exp - 1) + digits).replace(/0+$/, "");
    body = "0." + frac;
  }
  return (neg ? "-" : "") + body;
}

/** Python `f"{x:+.<digits>f}"`. */
export function fmtSigned(x: number, digits: number, pyFormatFixed: (x: number, d: number) => string): string {
  const s = pyFormatFixed(x, digits);
  return s.startsWith("-") ? s : "+" + s;
}

/** Python `f"{x:+g}"`. */
export function fmtGSigned(v: number, prec = 6): string {
  const s = fmtG(v, prec);
  return s.startsWith("-") ? s : "+" + s;
}
