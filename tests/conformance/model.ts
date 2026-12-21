/** Dump a solved Diagram like `tools/corpus/_model.py` (`model_dump`, `outputs`), and compare with the corpus. */
import type { Diagram } from "../../src/diagram.js";
import { auditFindings, findingsJson } from "../../src/audit.js";
import { setLayoutWarningHandler } from "../../src/layout/base.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

export function modelDump(diag: Diagram): Json {
  diag.ensureSolved();
  const elements = diag.allElements().map((el) => {
    const b = el.bounds;
    return {
      id: el.id,
      type: el.constructor.name,
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      parent: el.parent?.id ?? null,
    };
  });
  const edges = diag.edges.map((e) => {
    const path = diag.routes.get(e);
    const rec: Json = { source: (e.source as any)?.id ?? null, target: (e.target as any)?.id ?? null, label: e.label || "" };
    if (path !== undefined) {
      rec.kind = path.kind;
      rec.points = path.points.map((p) => [p.x, p.y]);
      rec.corner_radius = path.cornerRadius;
    }
    return rec;
  });
  return {
    title: diag.title,
    theme: diag.theme.name,
    canvas: { width: diag.width, height: diag.height },
    elements,
    edges,
  };
}

/** Every output of `diag` the corpus records, keyed by file name (JSON ones as values, text as strings). */
export function outputs(diag: Diagram, stem: string): Record<string, Json> {
  const warnings: string[] = [];
  const restore = setLayoutWarningHandler((w) => {
    warnings.push(w.message);
  });
  let svg: string;
  let model: Json;
  try {
    svg = diag.renderSvg();
    model = modelDump(diag);
  } finally {
    restore();
  }
  const out: Record<string, Json> = { "out.svg": svg, "model.json": model, "layout_warnings.json": warnings };
  out["bom.json"] = JSON.parse(diag.bom.toJson());
  out["README.md"] = diag.generateReadme(`${stem}.svg`);
  try {
    out["lint.json"] = findingsJson(auditFindings(diag));
  } catch (exc) {
    out["lint.json"] = { error: `${(exc as Error).name}: ${(exc as Error).message}` };
  }
  return out;
}

export interface Verdict {
  status: "exact" | "near" | "fail";
  detail?: string;
}

/** Deep comparison of JSON values: numbers equal -> exact, within `tol` -> near, anything else -> fail. */
export function compareJson(actual: Json, expected: Json, tol = 0.0011): Verdict {
  let near: string | undefined;
  const walk = (a: Json, e: Json, path: string): string | null => {
    if (typeof a === "number" && typeof e === "number") {
      if (a === e || (Number.isNaN(a) && Number.isNaN(e))) return null;
      if (Math.abs(a - e) <= tol) {
        near ??= `${path}: ${a} vs ${e}`;
        return null;
      }
      return `${path}: ${a} vs ${e}`;
    }
    if (Array.isArray(a) && Array.isArray(e)) {
      if (a.length !== e.length) return `${path}: length ${a.length} vs ${e.length}`;
      for (let i = 0; i < a.length; i++) {
        const r = walk(a[i], e[i], `${path}/${i}`);
        if (r) return r;
      }
      return null;
    }
    if (a && e && typeof a === "object" && typeof e === "object" && !Array.isArray(a) && !Array.isArray(e)) {
      const ka = Object.keys(a);
      const ke = Object.keys(e);
      if (ka.join("\0") !== ke.join("\0")) return `${path}: keys [${ka}] vs [${ke}]`;
      for (const k of ka) {
        const r = walk(a[k], e[k], `${path}/${k}`);
        if (r) return r;
      }
      return null;
    }
    return a === e ? null : `${path}: ${JSON.stringify(a)?.slice(0, 80)} vs ${JSON.stringify(e)?.slice(0, 80)}`;
  };
  const bad = walk(actual, expected, "");
  if (bad) return { status: "fail", detail: bad };
  return near ? { status: "near", detail: near } : { status: "exact" };
}
