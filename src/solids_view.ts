/**
 * Hidden lines for any closed polyhedron, convex or not.
 *
 * `visibility` orders faces back to front from where their outlines overlap,
 * and splits each edge into the stretches nearer faces hide, by testing it
 * against every face that looks towards the viewer. Plain tuples in and out,
 * like `solids_mesh`.
 */
import { pyHypot } from "./py/math.js";
import { pySum } from "./py/format.js";
import { EPS, dot, edgeFaces, extent, sortedEdges, type Face, type Pt2, type Vec3 } from "./solids_mesh.js";

/** Strictly inside (even-odd), and more than `tol` from every side. */
function inside2(pt: Pt2, poly: readonly Pt2[], tol: number): boolean {
  const m = poly.length;
  let hit = false;
  for (let k = 0; k < m; k++) {
    const [x0, y0] = poly[k]!;
    const [x1, y1] = poly[(k + 1) % m]!;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const ll = dx * dx + dy * dy;
    const t = ll === 0 ? 0.0 : Math.max(0.0, Math.min(1.0, ((pt[0] - x0) * dx + (pt[1] - y0) * dy) / ll));
    if (pyHypot(pt[0] - x0 - t * dx, pt[1] - y0 - t * dy) <= tol) return false;
    if (y0 > pt[1] !== y1 > pt[1] && pt[0] < x0 + ((pt[1] - y0) * dx) / dy) hit = !hit;
  }
  return hit;
}

/** Depth as `A*x + B*y + C` over a planar face, from its widest corner triple. */
function fitDepth(pts: readonly Pt2[], zs: readonly number[], tol: number): [number, number, number] | null {
  let best = 0.0;
  let pick: [number, number, number, number] | null = null;
  const m = pts.length;
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      for (let k = j + 1; k < m; k++) {
        const [x0, y0] = pts[i]!;
        const [x1, y1] = pts[j]!;
        const [x2, y2] = pts[k]!;
        const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(det) > best) {
          best = Math.abs(det);
          pick = [i, j, k, det];
        }
      }
    }
  }
  if (pick === null || best <= tol * tol) return null; // seen edge-on
  const [i, j, k, det] = pick;
  const [x0, y0] = pts[i]!;
  const [x1, y1] = pts[j]!;
  const [x2, y2] = pts[k]!;
  const z0 = zs[i]!;
  const z1 = zs[j]!;
  const z2 = zs[k]!;
  const a = ((z1 - z0) * (y2 - y0) - (z2 - z0) * (y1 - y0)) / det;
  const bb = ((x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)) / det;
  return [a, bb, z0 - a * x0 - bb * y0];
}

/** A point inside both polygons, if their insides overlap. */
function overlapPoint(pa: readonly Pt2[], pb: readonly Pt2[], tol: number): Pt2 | null {
  const cands: Pt2[] = [...pa, ...pb];
  for (const poly of [pa, pb]) {
    cands.push([pySum(poly.map((p) => p[0])) / poly.length, pySum(poly.map((p) => p[1])) / poly.length]);
  }
  const step = 1e3 * tol;
  for (let i = 0; i < pa.length; i++) {
    const a0 = pa[i]!;
    const a1 = pa[(i + 1) % pa.length]!;
    for (let j = 0; j < pb.length; j++) {
      const b0 = pb[j]!;
      const b1 = pb[(j + 1) % pb.length]!;
      const r: Pt2 = [a1[0] - a0[0], a1[1] - a0[1]];
      const s: Pt2 = [b1[0] - b0[0], b1[1] - b0[1]];
      const den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) <= tol * tol) continue;
      const t = ((b0[0] - a0[0]) * s[1] - (b0[1] - a0[1]) * s[0]) / den;
      const u = ((b0[0] - a0[0]) * r[1] - (b0[1] - a0[1]) * r[0]) / den;
      if (0.0 <= t && t <= 1.0 && 0.0 <= u && u <= 1.0) {
        const x = a0[0] + t * r[0];
        const y = a0[1] + t * r[1];
        const rl = pyHypot(r[0], r[1]);
        const sl = pyHypot(s[0], s[1]);
        for (const su of [-1, 1]) {
          for (const sv of [-1, 1]) {
            cands.push([
              x + step * ((su * r[0]) / rl + (sv * s[0]) / sl),
              y + step * ((su * r[1]) / rl + (sv * s[1]) / sl),
            ]);
          }
        }
      }
    }
  }
  for (let i = 0; i < pa.length; i++) {
    for (let j = 0; j < pb.length; j++) {
      cands.push([(pa[i]![0] + pb[j]![0]) / 2, (pa[i]![1] + pb[j]![1]) / 2]);
    }
  }
  for (const c of cands) if (inside2(c, pa, tol) && inside2(c, pb, tol)) return c;
  return null;
}

/** `[a, b, t0, t1, visible]` along edge a-b (a < b). */
export type Stretch = [number, number, number, number, boolean];

/**
 * Which faces are seen, the faces back to front, and each edge in visible/hidden stretches.
 *
 * Stretches are `[a, b, t0, t1, visible]` along edge a-b (a < b). Edges
 * between two faces in one plane are not drawn. Correct for any closed
 * solid: nothing assumes convexity.
 */
export function visibility(
  verts: readonly Vec3[],
  faces: readonly Face[],
  normals: readonly Vec3[],
  xAxis: Vec3,
  yAxis: Vec3,
  view: Vec3,
): [boolean[], number[], Stretch[]] {
  const tol = EPS * extent(verts);
  const scr: Pt2[] = verts.map((v) => [dot(xAxis, v), dot(yAxis, v)]);
  const zs = verts.map((v) => dot(view, v));
  const front = normals.map((n) => dot(n, view) > EPS);
  const polys = faces.map((f) => f.map((i) => scr[i]!));
  const planes = faces.map((f, fi) => fitDepth(polys[fi]!, f.map((i) => zs[i]!), tol));
  const mean = faces.map((f) => pySum(f.map((i) => zs[i]!)) / f.length);

  const depthAt = (fi: number, p: Pt2): number => {
    const [a, b, c] = planes[fi]!;
    return a * p[0] + b * p[1] + c;
  };

  // Face order: back faces, then front faces; within each, a face goes before any it hides.
  const order: number[] = [];
  for (const groupFront of [false, true]) {
    const group: number[] = [];
    for (let fi = 0; fi < faces.length; fi++) if (front[fi] === groupFront) group.push(fi);
    const after = new Map<number, number[]>(group.map((fi) => [fi, []]));
    const indeg = new Map<number, number>(group.map((fi) => [fi, 0]));
    for (let x = 0; x < group.length; x++) {
      for (let y = x + 1; y < group.length; y++) {
        const fa = group[x]!;
        const fb = group[y]!;
        if (planes[fa] === null || planes[fb] === null) continue;
        const p = overlapPoint(polys[fa]!, polys[fb]!, tol);
        if (p === null) continue;
        const gap = depthAt(fa, p) - depthAt(fb, p);
        if (Math.abs(gap) <= tol) continue;
        const [near, far] = gap > 0 ? [fa, fb] : [fb, fa];
        after.get(far)!.push(near);
        indeg.set(near, indeg.get(near)! + 1);
      }
    }
    // heapq of (mean, fi): always pops the smallest pair.
    const heap: number[] = group.filter((fi) => indeg.get(fi) === 0);
    const less = (p: number, q: number): boolean => mean[p]! < mean[q]! || (mean[p] === mean[q] && p < q);
    const done = new Set<number>();
    while (done.size < group.length) {
      let fi: number;
      if (heap.length === 0) {
        // a cycle: break it at the farthest face left
        let pick = -1;
        for (const g of group) {
          if (done.has(g)) continue;
          if (pick < 0 || less(g, pick)) pick = g;
        }
        fi = pick;
      } else {
        let bi = 0;
        for (let h = 1; h < heap.length; h++) if (less(heap[h]!, heap[bi]!)) bi = h;
        fi = heap.splice(bi, 1)[0]!;
        if (done.has(fi)) continue;
      }
      done.add(fi);
      order.push(fi);
      for (const nxt of after.get(fi)!) {
        indeg.set(nxt, indeg.get(nxt)! - 1);
        if (indeg.get(nxt) === 0 && !done.has(nxt)) heap.push(nxt);
      }
    }
  }

  const stretches: Stretch[] = [];
  const occluders: number[] = [];
  for (let fi = 0; fi < faces.length; fi++) if (front[fi] && planes[fi] !== null) occluders.push(fi);
  for (const { a, b, faces: meeting } of sortedEdges(edgeFaces(faces))) {
    if (meeting.length === 2 && dot(normals[meeting[0]!]!, normals[meeting[1]!]!) > 1.0 - 1e-9) {
      continue; // a seam inside one flat face
    }
    if (!meeting.some((fi) => front[fi])) {
      stretches.push([a, b, 0.0, 1.0, false]);
      continue;
    }
    const hidden = hiddenSpans(
      scr[a]!,
      scr[b]!,
      zs[a]!,
      zs[b]!,
      occluders.filter((fi) => !meeting.includes(fi)),
      polys,
      depthAt,
      tol,
    );
    for (const [t0, t1, vis] of spans(hidden)) stretches.push([a, b, t0, t1, vis]);
  }
  return [front, order, stretches];
}

function hiddenSpans(
  p0: Pt2,
  p1: Pt2,
  z0: number,
  z1: number,
  faces: readonly number[],
  polys: readonly (readonly Pt2[])[],
  depthAt: (fi: number, p: Pt2) => number,
  tol: number,
): [number, number][] {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const length = pyHypot(dx, dy);
  if (length <= tol) return [];
  const out: [number, number][] = [];
  for (const fi of faces) {
    const poly = polys[fi]!;
    const ts = new Set<number>([0.0, 1.0]);
    for (let k = 0; k < poly.length; k++) {
      const q0 = poly[k]!;
      const q1 = poly[(k + 1) % poly.length]!;
      const sx = q1[0] - q0[0];
      const sy = q1[1] - q0[1];
      const den = dx * sy - dy * sx;
      if (Math.abs(den) <= tol * tol) continue;
      const t = ((q0[0] - p0[0]) * sy - (q0[1] - p0[1]) * sx) / den;
      const u = ((q0[0] - p0[0]) * dy - (q0[1] - p0[1]) * dx) / den;
      if (0.0 < t && t < 1.0 && -1e-9 <= u && u <= 1.0 + 1e-9) ts.add(t);
    }
    const g0 = depthAt(fi, p0) - z0;
    const g1 = depthAt(fi, p1) - z1;
    if (g0 > 0 !== g1 > 0 && g0 !== g1) {
      const t = g0 / (g0 - g1);
      if (0.0 < t && t < 1.0) ts.add(t);
    }
    const cuts = [...ts].sort((x, y) => x - y);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const t0 = cuts[i]!;
      const t1 = cuts[i + 1]!;
      if ((t1 - t0) * length <= tol) continue;
      const tm = (t0 + t1) / 2;
      const m: Pt2 = [p0[0] + tm * dx, p0[1] + tm * dy];
      if (g0 + tm * (g1 - g0) > tol && inside2(m, poly, tol)) out.push([t0, t1]);
    }
  }
  return out;
}

/** [0, 1] cut into alternating visible and hidden stretches. */
function spans(hidden: readonly [number, number][]): [number, number, boolean][] {
  const merged: [number, number][] = [];
  const sorted = [...hidden].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  for (const [t0, t1] of sorted) {
    const last = merged[merged.length - 1];
    if (last && t0 <= last[1] + 1e-9) last[1] = Math.max(last[1], t1);
    else merged.push([t0, t1]);
  }
  const out: [number, number, boolean][] = [];
  let at = 0.0;
  for (const [t0, t1] of merged) {
    if (t0 > at + 1e-9) out.push([at, t0, true]);
    out.push([Math.max(at, t0), t1, false]);
    at = t1;
  }
  if (at < 1.0 - 1e-9) out.push([at, 1.0, true]);
  return out;
}
