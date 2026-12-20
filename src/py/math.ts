/**
 * CPython `math` module semantics. STUB: the bodies fall back to `Math.*` until
 * the wave 1 port replaces them with CPython-exact implementations. The names
 * and signatures are fixed: other modules import them now.
 */
export function pyHypot(...coords: number[]): number {
  return Math.hypot(...coords);
}
export function pySin(x: number): number {
  return Math.sin(x);
}
export function pyCos(x: number): number {
  return Math.cos(x);
}
export function pyTan(x: number): number {
  return Math.tan(x);
}
export function pyAtan2(y: number, x: number): number {
  return Math.atan2(y, x);
}
export function pyExp(x: number): number {
  return Math.exp(x);
}
/** `math.log(x)` or `math.log(x, base)`. */
export function pyLog(x: number, base?: number): number {
  return base === undefined ? Math.log(x) : Math.log(x) / Math.log(base);
}
export function pyLog10(x: number): number {
  return Math.log10(x);
}
export function pyErf(x: number): number {
  throw new Error("pyErf not yet ported");
}
/** Python `x ** y` for floats. */
export function pyPow(x: number, y: number): number {
  return Math.pow(x, y);
}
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
