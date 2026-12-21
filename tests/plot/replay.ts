/** Replay a corpus scene (see tools/corpus/_plot_common.py) with the TS Plot/Draft API. */
import { pyCos, pyExp, pyLog, pySin, pyTan } from "../../src/py/math.js";
import { pyRepr } from "../../src/py/format.js";
import { ZeroDivisionError } from "../../src/geometry.js";
import { ValueError } from "../../src/errors.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const FN1: Record<string, (x: number) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new ValueError("math domain error");
    return Math.sqrt(x);
  },
  sin: pySin,
  cos: pyCos,
  tan: pyTan,
  exp: (x) => {
    const v = pyExp(x);
    if (!Number.isFinite(v)) throw new RangeError("math range error");
    return v;
  },
  log: (x) => {
    if (x <= 0) throw new ValueError("math domain error");
    return pyLog(x);
  },
  inv: (x) => {
    if (x === 0) throw new ZeroDivisionError("division by zero");
    return 1 / x;
  },
  sq: (x) => x * x,
  cube: (x) => x * x * x,
  abs: Math.abs,
  half: (x) => 0.5 * x,
  neg: (x) => -x,
  ecg: (x) => x, // replaced by the draft test
};
const FN2: Record<string, (x: number, y: number) => number> = {
  xmy: (x, y) => x - y,
  inv_xy: (x, y) => {
    if (x === 0) throw new ZeroDivisionError("float division by zero");
    return y / x;
  },
  decay: (x, y) => x - 0.5 * y,
};
const FNPT: Record<string, (x: number, y: number) => [number, number]> = {
  rot: (x, y) => [-y, x],
  damped: (x, y) => [y, -x - 0.4 * y],
  blowup: (x, y) => [x * x + 1.0, y * y + 1.0],
  zero: (_x, _y) => [0.0, 0.0],
};

export const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function decode(v: any, extra: Record<string, (x: number) => number> = {}): any {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    if ("fn" in v) {
      if (v.kind === "2") return FN2[v.fn];
      if (v.kind === "pt") return FNPT[v.fn];
      return extra[v.fn] ?? FN1[v.fn];
    }
    if ("map" in v) return new Map<number, string>(v.map);
  }
  return v;
}

/** The record format of `enc` in Python: floats become repr strings, other objects "obj". */
export function enc(v: any): any {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "number") return pyRepr(v);
  if (Array.isArray(v)) return v.map(enc);
  return "obj";
}

export function replay(obj: any, ops: any[], extra: Record<string, (x: number) => number> = {}): any[] {
  return ops.map((op) => {
    const args = op.a.map((a: any) => decode(a, extra));
    const kw = Object.fromEntries(Object.entries(op.kw).map(([k, x]) => [camel(k), decode(x, extra)]));
    try {
      return enc(obj[camel(op.m)](...args, kw));
    } catch (e: any) {
      return { error: e.name, message: e.message };
    }
  });
}
