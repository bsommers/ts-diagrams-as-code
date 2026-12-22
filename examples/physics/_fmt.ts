/** Python format specs used by the example scripts that `py/format.ts` has no helper for. */
import { pyFormatFixed } from "../../src/py/format.js";

/** Python `format(x, ".{precision}g")` for a float (default six significant digits, trailing zeros dropped). */
export function pyG(x: number, precision = 6): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const exp = Number(x.toExponential(precision - 1).split("e")[1]);
  if (exp < -4 || exp >= precision) {
    const [m, e] = x.toExponential(precision - 1).split("e") as [string, string];
    const mant = m.includes(".") ? m.replace(/0+$/, "").replace(/\.$/, "") : m;
    const n = Math.abs(Number(e));
    return `${mant}e${Number(e) < 0 ? "-" : "+"}${n < 10 ? "0" : ""}${n}`;
  }
  const s = pyFormatFixed(x, precision - 1 - exp);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

/** Python `format(x, ",.{digits}f")`. */
export function pyCommaFixed(x: number, digits: number): string {
  const s = pyFormatFixed(x, digits);
  const neg = s.startsWith("-");
  const [int, frac] = (neg ? s.slice(1) : s).split(".") as [string, string | undefined];
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + grouped + (frac !== undefined ? `.${frac}` : "");
}
