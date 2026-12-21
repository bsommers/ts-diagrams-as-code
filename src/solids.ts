/**
 * Solids drawn in parallel projection: convex ones, and any closed polyhedron.
 *
 * A `Solid` is a set of 3D vertices and the faces that join them. A
 * `Projection` flattens it; `project()` returns the faces back to front and
 * every edge marked visible or hidden, so a figure can dash the hidden ones.
 * For a solid that is not convex, an edge comes back in stretches, hidden where
 * a nearer face covers it.
 *
 * `Solid.polyhedron` checks and winds an irregular solid; `clip` and
 * `cutaway` cut it and say which faces are the caps the cut leaves, so a
 * figure can hatch them. The mesh work is in `solids_mesh`, hidden lines in
 * `solids_view`.
 *
 * Model axes: x to the right, y up, z away from the viewer.
 */
import { ValueError } from "./errors.js";
import { Point } from "./geometry.js";
import { pySum } from "./py/format.js";
import { pyAtan2, pyCos, pySin } from "./py/math.js";
import * as mesh from "./solids_mesh.js";
import * as view from "./solids_view.js";
import { EPS, tupleRepr, type EdgeEntry } from "./solids_mesh.js";
import { pyMax, pyMin } from "./py/format.js";

export type Vec3 = readonly [number, number, number];
export type Face = readonly number[];
export { EPS };

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function unit(a: Vec3): Vec3 {
  const n = Math.sqrt(dot(a, a));
  return n > EPS ? [a[0] / n, a[1] / n, a[2] / n] : [0.0, 0.0, 0.0];
}

/**
 * A parallel projection: screen x and y as linear functions of model x, y, z.
 *
 * `view` points from the solid towards the viewer; a face is seen when its
 * outward normal has a positive component along it.
 */
export class Projection {
  constructor(
    readonly name: string,
    /** screen x = xAxis . p */
    readonly xAxis: Vec3,
    /** screen y = yAxis . p (screen y grows downwards) */
    readonly yAxis: Vec3,
    readonly view: Vec3,
  ) {
    Object.freeze(this);
  }

  /** Project a 3D point to 2D using the projection's x and y axes. */
  point(p: Vec3): Point {
    return new Point(dot(this.xAxis, p), dot(this.yAxis, p));
  }

  /** Larger is nearer the viewer. */
  depth(p: Vec3): number {
    return dot(this.view, p);
  }
}

/**
 * Front face drawn true; depth recedes up and to the right at `angle` degrees.
 *
 * `depthScale` 0.5 is a cabinet projection, 1.0 a cavalier one.
 */
export function oblique(angle = 45.0, depthScale = 0.5): Projection {
  const a = angle * (Math.PI / 180);
  const kx = depthScale * pyCos(a);
  const ky = depthScale * pySin(a);
  return new Projection("oblique", [1.0, 0.0, kx], [0.0, -1.0, -ky], [kx, ky, -1.0]);
}

/**
 * The three axes drawn 120 degrees apart, equally foreshortened; the top is seen.
 *
 * Here z comes towards the viewer's left and x towards the right.
 */
export function isometric(): Projection {
  const r = 30.0 * (Math.PI / 180);
  const c = pyCos(r);
  const s = pySin(r);
  return new Projection("isometric", [c, 0.0, -c], [s, -1.0, s], [1.0, 1.0, 1.0]);
}

/** A projected face: 2D points, whether it faces the viewer, its depth and its index in `Solid.faces`. */
export class ProjectedFace {
  constructor(
    readonly points: readonly Point[],
    /** faces the viewer */
    readonly front: boolean,
    readonly depth: number,
    /** position in `Solid.faces` */
    readonly index: number,
  ) {}
}

/** A projected edge between 2D points a and b, with whether it is visible. */
export class ProjectedEdge {
  constructor(
    readonly a: Point,
    readonly b: Point,
    readonly visible: boolean,
  ) {}
}

/** A solid after a cut, and the indices in `solid.faces` of the caps the cut leaves. */
export class Cut {
  constructor(
    readonly solid: Solid,
    readonly caps: readonly number[],
  ) {}

  /** Each cap face as its 3D points. */
  capPolygons(): Vec3[][] {
    return this.caps.map((c) => this.solid.faces[c]!.map((i) => this.solid.vertices[i]!));
  }
}

function faceCmp(a: Face, b: Face): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  return a.length - b.length;
}

/**
 * A polyhedron: vertices, and faces as loops of vertex indices.
 *
 * The constructor only checks indices. `Solid.polyhedron` also checks the
 * faces are flat and close up, and winds them outwards.
 */
export class Solid {
  readonly vertices: readonly Vec3[];
  readonly faces: readonly Face[];
  private _convex: boolean | undefined;
  private _outwardDone = false;
  private _outwardVal: Face[] | null = null;

  constructor(vertices: Iterable<Vec3>, faces: Iterable<Iterable<number>>) {
    this.vertices = [...vertices].map((v) => [Number(v[0]), Number(v[1]), Number(v[2])] as Vec3);
    this.faces = [...faces].map((f) => [...f].map((i) => Math.trunc(Number(i))));
    for (const face of this.faces) {
      if (face.length < 3 || face.some((i) => !(0 <= i && i < this.vertices.length))) {
        throw new ValueError(`face ${tupleRepr(face)} needs at least three valid vertex indices`);
      }
    }
  }

  // ---------------------------------------------------------------- constructors

  /** A cuboid with one corner at the origin. */
  static box(width: number, height: number, depth: number): Solid {
    const w = width;
    const h = height;
    const d = depth;
    const v: Vec3[] = [
      [0, 0, 0],
      [w, 0, 0],
      [w, h, 0],
      [0, h, 0],
      [0, 0, d],
      [w, 0, d],
      [w, h, d],
      [0, h, d],
    ];
    const f = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [3, 2, 6, 7],
      [0, 3, 7, 4],
      [1, 2, 6, 5],
    ];
    return new Solid(v, f);
  }

  /** A polygon in the x-y plane, extruded `depth` along z. The base may be concave (an L, a U). */
  static prism(base: readonly (readonly [number, number])[], depth: number): Solid {
    const n = base.length;
    if (n < 3) throw new ValueError("a prism needs a base of at least three points");
    checkSimple(base);
    const v: Vec3[] = [...base.map(([x, y]) => [x, y, 0.0] as Vec3), ...base.map(([x, y]) => [x, y, depth] as Vec3)];
    const f: number[][] = [range(0, n), range(n, 2 * n)];
    for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
    return new Solid(v, f);
  }

  /** A convex polygon in the x-z plane (the floor) joined to `apex`. */
  static pyramid(base: readonly (readonly [number, number])[], apex: Vec3): Solid {
    const n = base.length;
    if (n < 3) throw new ValueError("a pyramid needs a base of at least three points");
    const v: Vec3[] = [...base.map(([x, z]) => [x, 0.0, z] as Vec3), [apex[0], apex[1], apex[2]]];
    const f: number[][] = [range(0, n)];
    for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n]);
    return new Solid(v, f);
  }

  /**
   * Any closed polyhedron, convex or not, from vertices and faces as vertex loops.
   *
   * Each face must be flat and every edge shared by exactly two faces;
   * loops may wind either way and are turned so their normals point out.
   * Raises ValueError saying which face or edge is wrong.
   */
  static polyhedron(vertices: readonly Vec3[], faces: readonly (readonly number[])[]): Solid {
    const verts: Vec3[] = vertices.map((v) => [Number(v[0]), Number(v[1]), Number(v[2])]);
    const loops = faces.map((f) => f.map((i) => Math.trunc(Number(i))));
    mesh.checkClosed(verts, loops);
    return new Solid(verts, mesh.orient(verts, loops));
  }

  /**
   * A block of steps: each `[width, height]` is a column, left to right, extruded along z.
   *
   * `[[60, 20], [30, 50]]` is an L; three falling heights make a stair.
   */
  static stepped(steps: readonly (readonly [number, number])[], depth: number): Solid {
    if (steps.length === 0) throw new ValueError("a stepped block needs at least one step");
    if (steps.some(([w, h]) => w <= 0 || h <= 0)) {
      throw new ValueError("every step needs a positive width and height");
    }
    const edges = [0.0];
    for (const [w] of steps) edges.push(edges[edges.length - 1]! + w);
    const base: [number, number][] = [
      [0.0, 0.0],
      [edges[edges.length - 1]!, 0.0],
    ];
    for (let k = steps.length - 1; k >= 0; k--) {
      const h = steps[k]![1];
      base.push([edges[k + 1]!, h], [edges[k]!, h]);
    }
    return Solid.prism(tidy(base), depth);
  }

  /** The convex hull of `points`. Meant for the few dozen points of a figure. */
  static hull(points: readonly Vec3[]): Solid {
    const pts: Vec3[] = [];
    for (const p of points) {
      const q: Vec3 = [Number(p[0]), Number(p[1]), Number(p[2])];
      if (pts.every((o) => pyMax(Math.abs(q[0] - o[0]), Math.abs(q[1] - o[1]), Math.abs(q[2] - o[2])) > EPS)) {
        pts.push(q);
      }
    }
    const n = pts.length;
    let scale = 1.0;
    if (pts.length > 0) {
      let m = -Infinity;
      for (const p of pts) for (const c of p) if (Math.abs(c) > m) m = Math.abs(c);
      scale = m || 1.0;
    }
    const tol = 1e-9 * scale * scale * scale + 1e-9;
    const faces = new Map<string, Face>();
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        for (let k = j + 1; k < n; k++) {
          const normal = cross(sub(pts[j]!, pts[i]!), sub(pts[k]!, pts[i]!));
          if (dot(normal, normal) < tol * tol) continue;
          const sides = pts.map((p) => dot(normal, sub(p, pts[i]!)));
          if (sides.some((s) => s > tol) && sides.some((s) => s < -tol)) continue;
          const on: number[] = [];
          sides.forEach((s, m) => {
            if (Math.abs(s) <= tol) on.push(m);
          });
          const key = on.join(",");
          if (!faces.has(key)) faces.set(key, ordered(pts, on, unit(normal)));
        }
      }
    }
    if (faces.size < 4) throw new ValueError("points do not span a solid (need four that are not coplanar)");
    const used = [...new Set([...faces.values()].flatMap((f) => [...f]))].sort((a, b) => a - b);
    const remap = new Map<number, number>();
    used.forEach((old, nw) => remap.set(old, nw));
    return new Solid(
      used.map((i) => pts[i]!),
      [...faces.values()].sort(faceCmp).map((f) => f.map((i) => remap.get(i)!)),
    );
  }

  // ------------------------------------------------------------------- geometry

  /** Mean of the solid's vertices. */
  get centroid(): Vec3 {
    const n = this.vertices.length;
    return [
      pySum(this.vertices.map((v) => v[0])) / n,
      pySum(this.vertices.map((v) => v[1])) / n,
      pySum(this.vertices.map((v) => v[2])) / n,
    ];
  }

  /** True when every vertex lies on or behind the plane of every face. */
  get convex(): boolean {
    if (this._convex === undefined) {
      let m = 1.0;
      if (this.vertices.length > 0) {
        m = -Infinity;
        for (const v of this.vertices) for (const c of v) if (Math.abs(c) > m) m = Math.abs(c);
      }
      const tol = EPS * pyMax(1.0, m);
      let result = true;
      for (let fi = 0; fi < this.faces.length && result; fi++) {
        const face = this.faces[fi]!;
        const n = this.centroidNormal(fi);
        const a = this.vertices[face[0]!]!;
        if (this.vertices.some((v) => dot(n, sub(v, a)) > tol)) result = false;
      }
      this._convex = result;
    }
    return this._convex;
  }

  /** The faces wound outwards, or null when they do not close up. */
  private get outward(): Face[] | null {
    if (!this._outwardDone) {
      try {
        this._outwardVal = mesh.orient(this.vertices, this.faces);
      } catch (e) {
        if (!(e instanceof ValueError)) throw e;
        this._outwardVal = null;
      }
      this._outwardDone = true;
    }
    return this._outwardVal;
  }

  private closed(): Face[] {
    mesh.checkClosed(this.vertices, this.faces);
    return mesh.orient(this.vertices, this.faces);
  }

  /** Outward unit normal of a face, whichever way its loop is wound. */
  normal(faceIndex: number): Vec3 {
    const out = this.outward;
    if (!this.convex && out !== null) return unit(mesh.newell(this.vertices, out[faceIndex]!));
    return this.centroidNormal(faceIndex);
  }

  private centroidNormal(faceIndex: number): Vec3 {
    const face = this.faces[faceIndex]!;
    const a = this.vertices[face[0]!]!;
    let normal: Vec3 = [0.0, 0.0, 0.0];
    for (let i = 1; i < face.length - 1; i++) {
      const part = cross(sub(this.vertices[face[i]!]!, a), sub(this.vertices[face[i + 1]!]!, a));
      normal = [normal[0] + part[0], normal[1] + part[1], normal[2] + part[2]];
    }
    normal = unit(normal);
    if (dot(normal, sub(a, this.centroid)) < 0.0) normal = [-normal[0], -normal[1], -normal[2]];
    return normal;
  }

  /** Each edge as a sorted vertex pair `(a, b)`, with the faces that meet along it (insertion order). */
  edges(): EdgeEntry[] {
    return [...mesh.edgeFaces(this.faces).values()];
  }

  /** Enclosed volume, by the divergence theorem. Raises ValueError if the solid is not closed. */
  volume(): number {
    return mesh.signedVolume(this.vertices, this.closed());
  }

  /** Total area of the faces. */
  area(): number {
    return pySum(this.faces.map((f) => {
      const a = mesh.newell(this.vertices, f);
      return Math.sqrt(dot(a, a));
    })) / 2.0;
  }

  /** Return a copy shifted by (dx, dy, dz). */
  translated(dx: number, dy: number, dz: number): Solid {
    return new Solid(
      this.vertices.map(([x, y, z]) => [x + dx, y + dy, z + dz] as Vec3),
      this.faces,
    );
  }

  /**
   * The polygon where the plane through `point` with `normal` cuts the solid.
   *
   * A plane can cut a solid that is not convex in several pieces: then this
   * raises ValueError and `sections()` gives them all.
   */
  section(point: Vec3, normal: Vec3): Vec3[] {
    if (!this.convex) {
      const pieces = this.sections(point, normal);
      if (pieces.length > 1) {
        throw new ValueError(`the plane cuts this solid in ${pieces.length} pieces; use sections()`);
      }
      return pieces.length ? pieces[0]! : [];
    }
    const n = unit(normal);
    const hits: Vec3[] = [];
    for (const { a, b } of this.edges()) {
      const pa = this.vertices[a]!;
      const pb = this.vertices[b]!;
      const da = dot(n, sub(pa, point));
      const db = dot(n, sub(pb, point));
      if (Math.abs(da) <= EPS) hits.push(pa);
      if (Math.abs(db) <= EPS) hits.push(pb);
      if (da * db < -EPS * EPS && Math.abs(da) > EPS && Math.abs(db) > EPS) {
        const t = da / (da - db);
        hits.push([pa[0] + t * (pb[0] - pa[0]), pa[1] + t * (pb[1] - pa[1]), pa[2] + t * (pb[2] - pa[2])]);
      }
    }
    const uniq: Vec3[] = [];
    for (const h of hits) {
      if (uniq.every((u) => pyMax(Math.abs(h[0] - u[0]), Math.abs(h[1] - u[1]), Math.abs(h[2] - u[2])) > 1e-6)) {
        uniq.push(h);
      }
    }
    if (uniq.length < 3) return [];
    const order = ordered(uniq, range(0, uniq.length), n);
    return order.map((i) => uniq[i]!);
  }

  /** Every polygon where the plane cuts the solid, each wound anticlockwise about `normal`. */
  sections(point: Vec3, normal: Vec3): Vec3[][] {
    if (this.convex) {
      const one = this.section(point, normal);
      return one.length ? [one] : [];
    }
    const n = unit(normal);
    const d = this.vertices.map((v) => dot(n, sub(v, point)));
    const tol = EPS * mesh.extent(this.vertices);
    if (pyMin(...d) >= -tol || pyMax(...d) <= tol) return [];
    return this.clip(point, normal).capPolygons();
  }

  /** The part of the solid behind the plane (the side `normal` points away from). */
  clipped(point: Vec3, normal: Vec3): Solid {
    if (!this.convex) return this.clip(point, normal).solid;
    const n = unit(normal);
    const keep = this.vertices.filter((v) => dot(n, sub(v, point)) <= EPS);
    return Solid.hull([...keep, ...this.section(point, normal)]);
  }

  /**
   * Keep the part behind the plane, faces cut one by one, and close it with cap faces.
   *
   * Works on any closed solid; a concave one can leave several caps.
   * `Cut.caps` lists them, so a figure can hatch or tint the section.
   */
  clip(point: Vec3, normal: Vec3): Cut {
    const [verts, faces, source] = mesh.clipMesh(this.vertices, this.closed(), point, normal);
    if (faces.length === 0) throw new ValueError("nothing of the solid lies behind the plane");
    const caps: number[] = [];
    source.forEach((s, i) => {
      if (s < 0) caps.push(i);
    });
    return new Cut(new Solid(verts, faces), caps);
  }

  /**
   * Remove only the part in front of every one of the `[point, normal]` planes.
   *
   * One plane is a plain clip; two take out a wedge along an edge; three
   * take out a corner, like the cut-open box of a technical drawing.
   * `cornerPlanes()` builds the three for a corner. `Cut.caps` are
   * the new faces inside the solid.
   */
  cutaway(planes: readonly (readonly [Vec3, Vec3])[]): Cut {
    const [verts, faces, caps] = mesh.cutawayMesh(this.vertices, this.closed(), [...planes]);
    return new Cut(new Solid(verts, faces), caps);
  }

  // ----------------------------------------------------------------- projection

  /**
   * Faces sorted back to front, and every edge marked visible or hidden.
   *
   * For a solid that is not convex, faces are ordered by which hides which
   * where they overlap, and an edge comes back as several stretches when a
   * nearer face covers part of it. Edges inside one flat face are left out.
   */
  project(projection: Projection, scale = 1.0): [ProjectedFace[], ProjectedEdge[]] {
    const pts = this.vertices.map((v) => projection.point(v).mul(scale));
    if (!this.convex) return this.projectGeneral(projection, pts);
    const front = this.faces.map((_, i) => dot(this.normal(i), projection.view) > EPS);
    const faces = this.faces.map(
      (face, fi) =>
        new ProjectedFace(
          face.map((i) => pts[i]!),
          front[fi]!,
          pySum(face.map((i) => projection.depth(this.vertices[i]!))) / face.length,
          fi,
        ),
    );
    // Back faces first, then by distance, so nearer faces are painted over farther ones.
    faces.sort((p, q) => Number(p.front) - Number(q.front) || (p.depth < q.depth ? -1 : p.depth > q.depth ? 1 : 0) || p.index - q.index);
    const edges = mesh
      .sortedEdges(mesh.edgeFaces(this.faces))
      .map((e) => new ProjectedEdge(pts[e.a]!, pts[e.b]!, e.faces.some((fi) => front[fi])));
    return [faces, edges];
  }

  private projectGeneral(projection: Projection, pts: Point[]): [ProjectedFace[], ProjectedEdge[]] {
    const out = this.outward;
    const loops: readonly Face[] = out !== null && out.length ? out : this.faces;
    const normals = this.faces.map((_, i) => this.normal(i));
    const [front, order, stretches] = view.visibility(
      this.vertices,
      loops,
      normals,
      projection.xAxis,
      projection.yAxis,
      projection.view,
    );
    const faces = order.map(
      (fi) =>
        new ProjectedFace(
          this.faces[fi]!.map((i) => pts[i]!),
          front[fi]!,
          pySum(this.faces[fi]!.map((i) => projection.depth(this.vertices[i]!))) / this.faces[fi]!.length,
          fi,
        ),
    );
    const at = (a: number, b: number, t: number): Point => {
      if (t <= 0.0) return pts[a]!;
      if (t >= 1.0) return pts[b]!;
      return new Point(pts[a]!.x + t * (pts[b]!.x - pts[a]!.x), pts[a]!.y + t * (pts[b]!.y - pts[a]!.y));
    };
    const edges = stretches.map(([a, b, t0, t1, vis]) => new ProjectedEdge(at(a, b, t0), at(a, b, t1), vis));
    return [faces, edges];
  }
}

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}

/** Raise ValueError if the polygon crosses itself or has no area. */
function checkSimple(base: readonly (readonly [number, number])[]): void {
  const pts: [number, number][] = base.map(([x, y]) => [Number(x), Number(y)]);
  const n = pts.length;
  const area = pySum(
    pts.map((p, i) => p[0] * pts[(i + 1) % n]![1] - pts[(i + 1) % n]![0] * p[1]),
  );
  if (Math.abs(area) <= EPS) throw new ValueError("the base polygon has no area");
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsTouch(pts[i]!, pts[(i + 1) % n]!, pts[j]!, pts[(j + 1) % n]!)) {
        throw new ValueError(`the base polygon crosses itself (sides ${i} and ${j})`);
      }
    }
  }
}

type P2 = readonly [number, number];

function segmentsTouch(a: P2, b: P2, c: P2, d: P2): boolean {
  const side = (p: P2, q: P2, r: P2): number => {
    const v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return Math.abs(v) <= EPS ? 0 : v > 0 ? 1 : -1;
  };
  const between = (p: P2, q: P2, r: P2): boolean =>
    Math.min(p[0], q[0]) - EPS <= r[0] &&
    r[0] <= Math.max(p[0], q[0]) + EPS &&
    Math.min(p[1], q[1]) - EPS <= r[1] &&
    r[1] <= Math.max(p[1], q[1]) + EPS;
  const s1 = side(a, b, c);
  const s2 = side(a, b, d);
  const s3 = side(c, d, a);
  const s4 = side(c, d, b);
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  return (
    (s1 === 0 && between(a, b, c)) ||
    (s2 === 0 && between(a, b, d)) ||
    (s3 === 0 && between(c, d, a)) ||
    (s4 === 0 && between(c, d, b))
  );
}

/** Drop repeated and collinear points from a closed polygon. */
function tidy(base: readonly [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const p of base) {
    const last = out[out.length - 1];
    if (!last || Math.abs(p[0] - last[0]) > EPS || Math.abs(p[1] - last[1]) > EPS) out.push(p);
  }
  if (out.length > 1 && Math.abs(out[0]![0] - out[out.length - 1]![0]) <= EPS && Math.abs(out[0]![1] - out[out.length - 1]![1]) <= EPS) {
    out.pop();
  }
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length]!;
      const b = out[i]!;
      const c = out[(i + 1) % out.length]!;
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) <= EPS) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/**
 * The three axis planes through `point` that fence off one corner, for `Solid.cutaway`.
 *
 * `toward` picks the corner by its signs: `[1, 1, -1]` is the corner of
 * larger x and y and smaller z. A zero leaves that axis uncut (a wedge).
 */
export function cornerPlanes(point: Vec3, toward: Vec3 = [1.0, 1.0, 1.0]): [Vec3, Vec3][] {
  const p: Vec3 = [Number(point[0]), Number(point[1]), Number(point[2])];
  const out: [Vec3, Vec3][] = [];
  for (let axis = 0; axis < 3; axis++) {
    if (toward[axis] === 0) continue;
    const n: [number, number, number] = [0.0, 0.0, 0.0];
    n[axis] = toward[axis]! > 0 ? 1.0 : -1.0;
    out.push([p, n]);
  }
  if (out.length === 0) throw new ValueError("toward needs at least one non-zero sign");
  return out;
}

/** `indices` sorted around their centroid, in the plane with `normal`. */
function ordered(pts: readonly Vec3[], indices: number[], normal: Vec3): number[] {
  const n = indices.length;
  const c: Vec3 = [
    pySum(indices.map((i) => pts[i]![0])) / n,
    pySum(indices.map((i) => pts[i]![1])) / n,
    pySum(indices.map((i) => pts[i]![2])) / n,
  ];
  const u = unit(sub(pts[indices[0]!]!, c));
  const v = cross(normal, u);
  const keyed = indices.map((i) => {
    const d = sub(pts[i]!, c);
    return [pyAtan2(dot(d, v), dot(d, u)), i] as const;
  });
  keyed.sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0));
  return keyed.map((k) => k[1]);
}

/** The cut polygon of `Solid.section`, projected. */
export function sectionPoints(solid: Solid, point: Vec3, normal: Vec3, projection: Projection, scale = 1.0): Point[] {
  return solid.section(point, normal).map((p) => projection.point(p).mul(scale));
}

/** A square patch of the plane through `point`, projected, for drawing a cutting plane. */
export function planePoints(
  point: Vec3,
  normal: Vec3,
  halfSize: number,
  projection: Projection,
  scale = 1.0,
  up: Vec3 | null = null,
): Point[] {
  const n = unit(normal);
  const ref: Vec3 = up ?? (Math.abs(n[1]) < 0.9 ? [0.0, 1.0, 0.0] : [1.0, 0.0, 0.0]);
  const u = unit(cross(ref, n));
  const v = cross(n, u);
  const out: Point[] = [];
  for (const [su, sv] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const p: Vec3 = [0, 1, 2].map((i) => point[i]! + halfSize * (su * u[i]! + sv * v[i]!)) as unknown as Vec3;
    out.push(projection.point(p).mul(scale));
  }
  return out;
}
