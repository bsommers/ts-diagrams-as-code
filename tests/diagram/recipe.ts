/** Replay a corpus recipe (see tools/corpus/units_bom.py `build`) with the TS Diagram API. */
import { Diagram } from "../../src/diagram.js";
import type { Element } from "../../src/elements.js";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { Style } from "../../src/style.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Recipe = { name: string; title: string; options?: Record<string, any>; ops: any[]; routes?: any[]; preSolved?: boolean };

const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function conv(v: any): any {
  if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && "$style" in v) return new Style(v["$style"]);
  return v;
}

function opts(o: Record<string, any> | undefined): Record<string, any> {
  return Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, conv(v)]));
}

/** Build the diagram a recipe describes. Nothing is solved unless the recipe has routes or `preSolved`. */
export function build(rec: Recipe): Diagram {
  const d = new Diagram(rec.title, opts(rec.options));
  const made = new Map<string, any>();
  const ref = (x: any): any => (x && typeof x === "object" && "ref" in x ? made.get(x.ref) : x);
  const end = (x: any): any => (typeof x === "string" ? made.get(x) : ref(x));

  const run = (ops: any[]): void => {
    for (const op of ops) {
      const o = opts(op.opts);
      switch (op.op) {
        case "shape": {
          const s = d.shape(op.label, o);
          made.set(s.id, s);
          break;
        }
        case "group":
        case "band": {
          const body = (g: Element): void => {
            made.set(g.id, g);
            run(op.ops ?? []);
          };
          if (op.op === "group") d.group(op.label, o, body);
          else d.band(op.label, o, body);
          break;
        }
        case "edge":
          d.connect(end(op.from), end(op.to), o);
          break;
        case "text":
        case "caption": {
          const s = (d as any)[op.op](op.text, o);
          made.set(s.id, s);
          break;
        }
        case "bracket": {
          const s = d.bracket(op.label ?? "", o);
          made.set(s.id, s);
          break;
        }
        case "point": {
          const s = d.point(op.x, op.y, o);
          made.set(s.id, s);
          break;
        }
        case "polygon": {
          const s = d.polygon(op.points, op.label ?? "", o);
          made.set(s.id, s);
          break;
        }
        case "anchor":
          made.set(op.name, made.get(op.id).anchor(op.side, op.fraction ?? 0.5));
          break;
        case "call":
          made.get(op.id)[camel(op.method)](...(op.args ?? []).map(ref));
          break;
        case "bounds": {
          const el = made.get(op.id);
          el.bounds = new Rect(op.x, op.y, op.w, op.h);
          el.width = op.w;
          el.height = op.h;
          break;
        }
        default:
          throw new Error(`unknown op ${op.op}`);
      }
    }
  };
  run(rec.ops);
  for (const r of rec.routes ?? []) {
    d.routes.set(d.edges[r.edge]!, new RoutedPath(r.kind as PathKind, r.points.map((p: number[]) => new Point(p[0]!, p[1]!)), r.cornerRadius ?? 0.0));
  }
  if (rec.routes !== undefined || rec.preSolved) {
    d.isSolved = true;
    d.solvedSignature = d.signature();
  }
  return d;
}

/** Maps become plain objects (recursively), so a record can be compared with `toEqual`. */
export function plain(x: any): any {
  if (x instanceof Map) return Object.fromEntries([...x].map(([k, v]) => [k, plain(v)]));
  if (Array.isArray(x)) return x.map(plain);
  if (x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype) {
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)]));
  }
  return x;
}
