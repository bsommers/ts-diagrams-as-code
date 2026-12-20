/**
 * Mesh algorithms behind `solids`: checks, orientation, plane cuts and hidden lines.
 *
 * Everything here works on plain tuples (a vertex list and faces as loops of
 * vertex indices) and does not assume the solid is convex, so `solids` can
 * wrap it for any closed polyhedron:
 *
 * - `checkClosed` and `orient`: planar faces, every edge shared by exactly
 *   two faces, loops wound so their normals point out.
 * - `clipMesh`, `splitMesh` and `cutawayMesh`: cut faces by planes,
 *   piece by piece, and close the cut with cap faces (several for a concave
 *   solid).
 *
 * Hidden lines for these solids are in `solids_view`.
 */
import { ValueError } from "./errors.js";
import { pyFormatFixed, pySum } from "./py/format.js";

export type Vec3 = readonly [number, number, number];
export type Pt2 = readonly [number, number];
export type Face = readonly number[];
export const EPS = 1e-7;

/** Python `min` over numbers: keeps the first of equal values. */
export function pyMin(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! < r) r = xs[i]!;
  return r;
}

/** Python `max` over numbers: keeps the first of equal values. */
export function pyMax(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > r) r = xs[i]!;
  return r;
}

/** Python `f"{x:.3g}"` for a finite float. */
export function formatG3(x: number): string {
  if (x === 0) return "0";
  const exp = x.toExponential(2);
  const m = /^(-?)(\d)\.(\d\d)e([+-]\d+)$/.exec(exp)!;
  const e = Number(m[4]);
  if (e < -4 || e >= 3) {
    let mant = `${m[2]}.${m[3]}`.replace(/\.?0+$/, "");
    if (mant === "") mant = m[2]!;
    const es = e < 0 ? "-" + String(-e).padStart(2, "0") : "+" + String(e).padStart(2, "0");
    return `${m[1]}${mant}e${es}`;
  }
  let s = pyFormatFixed(x, 2 - e);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

/** Python `repr` of a tuple of ints, e.g. `(0, 1, 2)`. */
export function tupleRepr(t: readonly number[]): string {
  return t.length === 1 ? `(${t[0]},)` : `(${t.join(", ")})`;
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function unit(a: Vec3): Vec3 {
  const n = Math.sqrt(dot(a, a));
  return n > EPS ? [a[0] / n, a[1] / n, a[2] / n] : [0.0, 0.0, 0.0];
}

export function isZero(a: Vec3): boolean {
  return a[0] === 0 && a[1] === 0 && a[2] === 0;
}

/** The largest side of the bounding box, at least 1, as a length scale for tolerances. */
export function extent(verts: readonly Vec3[]): number {
  if (verts.length === 0) return 1.0;
  let best = -Infinity;
  for (let i = 0; i < 3; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (const v of verts) {
      if (v[i]! > hi) hi = v[i]!;
      if (v[i]! < lo) lo = v[i]!;
    }
    if (hi - lo > best) best = hi - lo;
  }
  return pyMax(1.0, best);
}

/** Twice the face's vector area: points along its normal, by the loop's winding. */
export function newell(verts: readonly Vec3[], face: Face): Vec3 {
  let nx = 0.0;
  let ny = 0.0;
  let nz = 0.0;
  const m = face.length;
  for (let k = 0; k < m; k++) {
    const p = verts[face[k]!]!;
    const q = verts[face[(k + 1) % m]!]!;
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  }
  return [nx, ny, nz];
}

/** One edge: sorted vertex pair `a < b` (or equal) and the faces that meet along it. */
export interface EdgeEntry {
  a: number;
  b: number;
  faces: number[];
}

export const edgeKey = (a: number, b: number): string => `${a},${b}`;

/** Each edge as a sorted vertex pair, with the faces that meet along it (insertion order). */
export function edgeFaces(faces: readonly Face[]): Map<string, EdgeEntry> {
  const out = new Map<string, EdgeEntry>();
  faces.forEach((face, fi) => {
    for (const [a, b] of loopEdges(face)) {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const k = edgeKey(lo, hi);
      let e = out.get(k);
      if (e === undefined) {
        e = { a: lo, b: hi, faces: [] };
        out.set(k, e);
      }
      e.faces.push(fi);
    }
  });
  return out;
}

/** The entries of an `edgeFaces` map in sorted (a, b) order, like Python `sorted(d.items())`. */
export function sortedEdges(m: Map<string, EdgeEntry>): EdgeEntry[] {
  return [...m.values()].sort((x, y) => x.a - y.a || x.b - y.b);
}

export function loopEdges(face: Face): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < face.length; k++) out.push([face[k]!, face[(k + 1) % face.length]!]);
  return out;
}

function reversedFace(face: Face): Face {
  return [face[0]!, ...face.slice(1).reverse()];
}

// ----------------------------------------------------------------- checks

/** Raise ValueError unless the faces are planar and close up into a solid. */
export function checkClosed(verts: readonly Vec3[], faces: readonly Face[]): void {
  if (verts.length < 4 || faces.length < 4) {
    throw new ValueError("a polyhedron needs at least four vertices and four faces");
  }
  const size = extent(verts);
  for (let fi = 0; fi < faces.length; fi++) {
    const face = faces[fi]!;
    if (face.length < 3) {
      throw new ValueError(`face ${fi} has ${face.length} vertices; a face needs at least three`);
    }
    if (face.some((i) => !(0 <= i && i < verts.length))) {
      throw new ValueError(`face ${fi} ${tupleRepr(face)} refers to a vertex that does not exist`);
    }
    if (new Set(face).size !== face.length) {
      throw new ValueError(`face ${fi} ${tupleRepr(face)} repeats a vertex`);
    }
    const area = newell(verts, face);
    if (Math.sqrt(dot(area, area)) <= 1e-12 * size * size) {
      throw new ValueError(`face ${fi} ${tupleRepr(face)} has no area`);
    }
    const n = unit(area);
    const level = pySum(face.map((i) => dot(n, verts[i]!))) / face.length;
    for (const i of face) {
      const off = dot(n, verts[i]!) - level;
      if (Math.abs(off) > 1e-6 * size) {
        throw new ValueError(`face ${fi} is not planar: vertex ${i} is ${formatG3(Math.abs(off))} off its plane`);
      }
    }
  }
  for (const e of sortedEdges(edgeFaces(faces))) {
    if (e.faces.length !== 2) {
      throw new ValueError(
        `edge ${tupleRepr([e.a, e.b])} is shared by ${e.faces.length} face(s); a closed solid needs every edge ` +
          "shared by exactly two",
      );
    }
  }
}

/** Volume enclosed by the faces (divergence theorem); positive when they wind outwards. */
export function signedVolume(verts: readonly Vec3[], faces: readonly Face[]): number {
  if (faces.length === 0) return 0.0;
  const o = verts[faces[0]![0]!]!;
  let total = 0.0;
  for (const face of faces) {
    const a = sub(verts[face[0]!]!, o);
    for (let k = 1; k < face.length - 1; k++) {
      total += dot(a, cross(sub(verts[face[k]!]!, o), sub(verts[face[k + 1]!]!, o)));
    }
  }
  return total / 6.0;
}

/** The faces rewound so each edge is walked once each way and every normal points out. */
export function orient(verts: readonly Vec3[], faces: readonly Face[]): Face[] {
  const meeting = edgeFaces(faces);
  const directed = faces.map((f) => new Set(loopEdges(f).map(([a, b]) => edgeKey(a, b))));
  const flip: (boolean | null)[] = faces.map(() => null);
  const shells: number[][] = [];
  for (let start = 0; start < faces.length; start++) {
    if (flip[start] !== null) continue;
    flip[start] = false;
    const shell = [start];
    const queue = [start];
    let qi = 0;
    while (qi < queue.length) {
      const fi = queue[qi++]!;
      const face = flip[fi] ? reversedFace(faces[fi]!) : faces[fi]!;
      for (const [a, b] of loopEdges(face)) {
        for (const gj of meeting.get(edgeKey(Math.min(a, b), Math.max(a, b)))!.faces) {
          if (gj === fi) continue;
          const need = directed[gj]!.has(edgeKey(a, b));
          if (flip[gj] === null) {
            flip[gj] = need;
            shell.push(gj);
            queue.push(gj);
          } else if (flip[gj] !== need) {
            throw new ValueError("the faces cannot be wound consistently (the surface is not orientable)");
          }
        }
      }
    }
    shells.push(shell);
  }
  const out: Face[] = faces.map((f, i) => (flip[i] ? reversedFace(f) : [...f]));
  for (const shell of shells) {
    const volume = signedVolume(
      verts,
      shell.map((i) => out[i]!),
    );
    if (Math.abs(volume) <= 1e-12 * extent(verts) ** 3) {
      throw new ValueError("the faces enclose no volume");
    }
    if (volume < 0) for (const i of shell) out[i] = reversedFace(out[i]!);
  }
  return out;
}

// ------------------------------------------------------------ plane cuts

function cmpVec(a: Vec3, b: Vec3): number {
  for (let i = 0; i < 3; i++) {
    if (a[i]! < b[i]!) return -1;
    if (a[i]! > b[i]!) return 1;
  }
  return 0;
}

type SeqItem = [number, "v" | "exit" | "entry"];

/** Vertices of a mesh being cut, with each edge's crossing point made once. */
class Builder {
  verts: Vec3[];
  cache = new Map<string, number>();
  tol: number;

  constructor(verts: readonly Vec3[]) {
    this.verts = [...verts];
    this.tol = EPS * extent(this.verts);
  }

  /** Where edge a-b meets the plane. `inside` says a is on the kept side. */
  crossing(a: number, b: number, d: readonly number[], inside: boolean, tag: string): number {
    const key = `${tag}|${Math.min(a, b)}|${Math.max(a, b)}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    const on = inside ? a : b;
    let index: number;
    if (Math.abs(d[on]!) <= this.tol) {
      index = on; // the kept end lies in the plane
    } else {
      // Interpolate from the lexically smaller end, so both faces get the same bits.
      let lo = a;
      let hi = b;
      if (cmpVec(this.verts[b]!, this.verts[a]!) < 0) {
        lo = b;
        hi = a;
      }
      const t = d[lo]! / (d[lo]! - d[hi]!);
      const p = this.verts[lo]!;
      const q = this.verts[hi]!;
      this.verts.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
      index = this.verts.length - 1;
    }
    this.cache.set(key, index);
    return index;
  }

  /** The parts of `face` with `side * d <= tol` (on the plane counts as kept). */
  pieces(face: Face, d: readonly number[], side: number, normal: Vec3, tag: string): Face[] {
    const ins = face.map((i) => side * d[i]! <= this.tol);
    if (ins.every((x) => x)) return [face];
    if (!ins.some((x) => x)) return [];
    const m = face.length;
    const seq: SeqItem[] = [];
    for (let k = 0; k < m; k++) {
      const a = face[k]!;
      const b = face[(k + 1) % m]!;
      if (ins[k]) seq.push([a, "v"]);
      if (ins[k] !== ins[(k + 1) % m]) {
        seq.push([this.crossing(a, b, d, ins[k]!, tag), ins[k] ? "exit" : "entry"]);
      }
    }
    const outDir: Vec3 = [side * normal[0], side * normal[1], side * normal[2]];
    const line = cross(outDir, newell(this.verts, face));
    let spots: number[] = [];
    seq.forEach(([, kind], j) => {
      if (kind !== "v") spots.push(j);
    });
    const keyOf = (j: number): number => dot(line, this.verts[seq[j]![0]]!);
    spots = spots
      .map((j) => [keyOf(j), j] as const)
      .sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0))
      .map((p) => p[1]);
    spots = this.alternate(spots, seq, line);
    const jump = new Map<number, number>();
    for (let k = 0; k < spots.length; k += 2) jump.set(spots[k + 1]!, spots[k]!); // exit -> entry
    const used = new Set<number>();
    const out: Face[] = [];
    for (let start = 0; start < seq.length; start++) {
      if (used.has(start) || seq[start]![1] === "exit") continue;
      const loop: number[] = [];
      let j = start;
      for (;;) {
        used.add(j);
        loop.push(seq[j]![0]);
        const nxt = seq[j]![1] === "exit" ? jump.get(j)! : (j + 1) % seq.length;
        if (nxt === start) break;
        if (used.has(nxt)) throw new ValueError("a face could not be cut cleanly (degenerate crossing)");
        j = nxt;
      }
      const piece = despike(this.verts, dedupe(loop), this.tol);
      if (piece.length >= 3) {
        const area = newell(this.verts, piece);
        if (Math.sqrt(dot(area, area)) > this.tol * this.tol) out.push(piece);
      }
    }
    return out;
  }

  /** Order tied crossings so the kinds run entry, exit, entry, exit along the line. */
  alternate(spots: number[], seq: SeqItem[], line: Vec3): number[] {
    const scale = Math.sqrt(dot(line, line)) || 1.0;
    const out: number[] = [];
    let k = 0;
    while (k < spots.length) {
      const group = [spots[k]!];
      const s0 = dot(line, this.verts[seq[spots[k]!]![0]]!) / scale;
      k += 1;
      while (k < spots.length && Math.abs(dot(line, this.verts[seq[spots[k]!]![0]]!) / scale - s0) <= this.tol) {
        group.push(spots[k]!);
        k += 1;
      }
      const entries = group.filter((j) => seq[j]![1] === "entry");
      const exits = group.filter((j) => seq[j]![1] === "exit");
      const base = out.length;
      for (let pos = base; pos < base + group.length; pos++) {
        const pool = pos % 2 === 0 ? entries : exits;
        if (pool.length === 0) throw new ValueError("a face could not be cut cleanly (crossings do not pair up)");
        out.push(pool.shift()!);
      }
    }
    return out;
  }
}

function dedupe(loop: readonly number[]): number[] {
  const out: number[] = [];
  for (const i of loop) if (out.length === 0 || out[out.length - 1] !== i) out.push(i);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}

/**
 * Drop zero-width spikes: a vertex the loop runs out to and straight back from.
 * They appear where a face's own side lies in the cutting plane.
 */
function despike(verts: readonly Vec3[], loop: Face, tol: number): number[] {
  let out = [...loop];
  let changed = true;
  while (changed && out.length >= 3) {
    changed = false;
    for (let k = 0; k < out.length; k++) {
      const a = verts[out[(k - 1 + out.length) % out.length]!]!;
      const b = verts[out[k]!]!;
      const c = verts[out[(k + 1) % out.length]!]!;
      const ab = sub(b, a);
      const bc = sub(c, b);
      const bent = cross(ab, bc);
      if (dot(ab, bc) < 0 && Math.sqrt(dot(bent, bent)) <= tol * Math.sqrt(dot(ab, ab) + dot(bc, bc))) {
        out.splice(k, 1);
        out = dedupe(out);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/** The holes in a mesh of outward faces, each as a loop wound to close it. */
function openLoops(faces: readonly Face[]): Face[] {
  const directed = new Map<string, [number, number]>();
  for (const f of faces) for (const [a, b] of loopEdges(f)) directed.set(edgeKey(a, b), [a, b]);
  const succ = new Map<number, number[]>();
  const pairs = [...directed.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  for (const [a, b] of pairs) {
    if (!directed.has(edgeKey(b, a))) {
      const l = succ.get(b);
      if (l) l.push(a);
      else succ.set(b, [a]); // walked backwards, so the cap winds outwards too
    }
  }
  const loops: Face[] = [];
  for (const start of [...succ.keys()].sort((x, y) => x - y)) {
    while (succ.get(start)!.length > 0) {
      const loop = [start];
      let cur = succ.get(start)!.shift()!;
      while (cur !== start) {
        const nx = succ.get(cur);
        if (!nx || nx.length === 0) {
          throw new ValueError("the cut does not close up (the solid may not be closed)");
        }
        loop.push(cur);
        cur = nx.shift()!;
      }
      loops.push(loop);
    }
  }
  return loops;
}

function compact(verts: readonly Vec3[], faces: readonly Face[]): [Vec3[], Face[]] {
  const used = [...new Set(faces.flatMap((f) => [...f]))].sort((a, b) => a - b);
  const remap = new Map<number, number>();
  used.forEach((old, nw) => remap.set(old, nw));
  return [used.map((i) => verts[i]!), faces.map((f) => f.map((i) => remap.get(i)!))];
}

/**
 * Keep the part behind the plane (`normal` points at what goes); faces must wind outwards.
 *
 * Returns the vertices, the faces (cut faces first, then caps) and, for each
 * face, the index of the face it came from, or -1 for a cap. Empty when
 * nothing is left.
 */
export function clipMesh(
  verts: readonly Vec3[],
  faces: readonly Face[],
  point: Vec3,
  normal: Vec3,
  tag: string = "0",
): [Vec3[], Face[], number[]] {
  const n = unit(normal);
  if (isZero(n)) throw new ValueError("the cutting plane needs a non-zero normal");
  const b = new Builder(verts);
  const d = verts.map((v) => dot(n, sub(v, point)));
  if (d.every((x) => x <= b.tol)) return [[...verts], [...faces], faces.map((_, i) => i)];
  if (d.every((x) => x >= -b.tol)) return [[], [], []];
  const kept: Face[] = [];
  const source: number[] = [];
  faces.forEach((face, fi) => {
    if (face.every((i) => Math.abs(d[i]!) <= b.tol)) {
      // the face lies in the plane:
      if (dot(newell(verts, face), n) > 0) {
        // it stays if the solid is behind it
        kept.push(face);
        source.push(fi);
      }
      return;
    }
    const parts = b.pieces(face, d, 1, n, tag);
    for (const p of parts) {
      kept.push(p);
      source.push(fi);
    }
  });
  if (kept.length === 0) return [[], [], []];
  // The caps close whatever the cut left open.
  const caps: Face[] = [];
  for (const raw of openLoops(kept)) {
    const loop = despike(b.verts, raw, b.tol);
    if (loop.length < 3) continue;
    const area = newell(b.verts, loop);
    if (Math.sqrt(dot(area, area)) <= b.tol * b.tol) continue;
    if (dot(area, n) < 0) {
      throw new ValueError("the section through this solid has a hole, which cutting does not support");
    }
    caps.push(loop);
  }
  const [outVerts, outFaces] = compact(b.verts, [...kept, ...caps]);
  return [outVerts, outFaces, [...source, ...caps.map(() => -1)]];
}

/** Every face cut in two along the plane, both sides kept; returns each piece's source face. */
export function splitMesh(
  verts: readonly Vec3[],
  faces: readonly Face[],
  point: Vec3,
  normal: Vec3,
  tag: string,
): [Vec3[], Face[], number[]] {
  const n = unit(normal);
  const b = new Builder(verts);
  const d = verts.map((v) => dot(n, sub(v, point)));
  const out: Face[] = [];
  const source: number[] = [];
  faces.forEach((face, fi) => {
    if (face.every((i) => Math.abs(d[i]!) <= b.tol)) {
      out.push(face);
      source.push(fi);
      return;
    }
    const behind = b.pieces(face, d, 1, n, tag);
    const ahead = b.pieces(face, d, -1, n, tag);
    for (const p of [...behind, ...ahead]) {
      out.push(p);
      source.push(fi);
    }
  });
  return [b.verts, out, source];
}

/** Coplanar pieces of one face joined again where they share edges (left alone around a hole). */
function merge(verts: readonly Vec3[], faces: readonly Face[]): Face[] {
  if (faces.length < 2) return [...faces];
  const directed = new Map<string, [number, number]>();
  for (const f of faces) for (const [a, b] of loopEdges(f)) directed.set(edgeKey(a, b), [a, b]);
  const succ = new Map<number, number[]>();
  for (const [a, b] of directed.values()) {
    if (!directed.has(edgeKey(b, a))) {
      const l = succ.get(a);
      if (l) l.push(b);
      else succ.set(a, [b]);
    }
  }
  for (const v of succ.values()) if (v.length !== 1) return [...faces];
  const loops: Face[] = [];
  const seen = new Set<number>();
  for (const start of [...succ.keys()].sort((x, y) => x - y)) {
    if (seen.has(start)) continue;
    const loop: number[] = [];
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      loop.push(cur);
      cur = succ.get(cur)![0]!;
    }
    loops.push(loop);
  }
  const ref = newell(verts, faces[0]!);
  if (loops.some((loop) => loop.length < 3 || dot(newell(verts, loop), ref) <= 0)) return [...faces];
  return loops;
}

function weld(verts: readonly Vec3[], faces: readonly Face[], tol: number): [Vec3[], Face[]] {
  const out: Vec3[] = [];
  const remap = new Map<number, number>();
  verts.forEach((p, i) => {
    for (let j = 0; j < out.length; j++) {
      const q = out[j]!;
      if (pyMax(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])) <= tol) {
        remap.set(i, j);
        return;
      }
    }
    remap.set(i, out.length);
    out.push(p);
  });
  const welded = faces.map((f) => dedupe(f.map((i) => remap.get(i)!)));
  return [out, welded.filter((f) => f.length >= 3)];
}

/**
 * Remove the part in front of every plane at once (a wedge or a corner); returns caps' indices.
 *
 * Faces must wind outwards. The removed chunk is found by clipping to the
 * front of each plane in turn; its faces in the planes become the caps.
 */
export function cutawayMesh(
  verts: readonly Vec3[],
  faces: readonly Face[],
  planes: readonly (readonly [Vec3, Vec3])[],
): [Vec3[], Face[], number[]] {
  if (planes.length === 0) throw new ValueError("a cutaway needs at least one plane");
  const normals = planes.map(([, n]) => unit(n));
  if (normals.some((n) => isZero(n))) throw new ValueError("every cutaway plane needs a non-zero normal");
  // The removed chunk, remembering which plane each of its caps lies in.
  let chunkV: Vec3[] = [...verts];
  let chunkF: Face[] = [...faces];
  let tags: number[] = faces.map(() => -1);
  for (let k = 0; k < planes.length; k++) {
    const p = planes[k]![0];
    const n = normals[k]!;
    const [cv, cf, src] = clipMesh(chunkV, chunkF, p, [-n[0], -n[1], -n[2]], `chunk:${k}`);
    chunkV = cv;
    chunkF = cf;
    if (chunkF.length === 0) return [[...verts], [...faces], []];
    tags = src.map((s) => (s >= 0 ? tags[s]! : k));
  }
  const caps = chunkF.filter((_, i) => tags[i]! >= 0).map((f) => reversedFace(f));
  // The surface outside the chunk: every face split by every plane, pieces inside dropped.
  let surfV: Vec3[] = [...verts];
  let surfF: Face[] = [...faces];
  let srcF = faces.map((_, i) => i);
  for (let k = 0; k < planes.length; k++) {
    const [sv, sf, src] = splitMesh(surfV, surfF, planes[k]![0], normals[k]!, `split:${k}`);
    surfV = sv;
    surfF = sf;
    srcF = src.map((s) => srcF[s]!);
  }
  const tol = EPS * extent(verts);
  const groups = new Map<number, Face[]>();
  surfF.forEach((face, i) => {
    const origin = srcF[i]!;
    if (!inWedge(surfV, face, planes, normals, tol)) {
      const g = groups.get(origin);
      if (g) g.push(face);
      else groups.set(origin, [face]);
    }
  });
  const kept: Face[] = [];
  for (const origin of [...groups.keys()].sort((a, b) => a - b)) kept.push(...merge(surfV, groups.get(origin)!));
  const offset = surfV.length;
  const allV = [...surfV, ...chunkV];
  const allF = [...kept, ...caps.map((f) => f.map((i) => i + offset))];
  let [outV, outF] = weld(allV, allF, tol * 10);
  [outV, outF] = compact(outV, dropCollinear(outV, outF, tol));
  checkClosed(outV, outF);
  const capIdx: number[] = [];
  for (let i = kept.length; i < outF.length; i++) capIdx.push(i);
  return [outV, outF, capIdx];
}

/** Remove vertices left partway along a straight edge (two neighbours, in line). */
function dropCollinear(verts: readonly Vec3[], faces: readonly Face[], tol: number): Face[] {
  let out: Face[] = faces.map((f) => [...f]);
  for (;;) {
    const near = new Map<number, Set<number>>();
    for (const f of out) {
      for (const [a, b] of loopEdges(f)) {
        if (!near.has(a)) near.set(a, new Set());
        near.get(a)!.add(b);
        if (!near.has(b)) near.set(b, new Set());
        near.get(b)!.add(a);
      }
    }
    let drop: number | null = null;
    for (const v of [...near.keys()].sort((x, y) => x - y)) {
      const nb = near.get(v)!;
      if (nb.size === 2) {
        const [a, b] = [...nb].sort((x, y) => x - y) as [number, number];
        const gap = cross(sub(verts[v]!, verts[a]!), sub(verts[b]!, verts[a]!));
        const ba = sub(verts[b]!, verts[a]!);
        if (Math.sqrt(dot(gap, gap)) <= tol * Math.sqrt(dot(ba, ba))) {
          drop = v;
          break;
        }
      }
    }
    if (drop === null) return out;
    const d = drop;
    out = out.map((f) => f.filter((i) => i !== d));
  }
}

function inWedge(
  verts: readonly Vec3[],
  face: Face,
  planes: readonly (readonly [Vec3, Vec3])[],
  normals: readonly Vec3[],
  tol: number,
): boolean {
  for (let k = 0; k < planes.length; k++) {
    const p = planes[k]![0];
    const n = normals[k]!;
    const ds = face.map((i) => dot(n, sub(verts[i]!, p)));
    if (pyMin(...ds) < -tol) return false;
    if (pyMax(...ds) <= tol && dot(newell(verts, face), n) > 0) return false; // lies in the plane, solid behind: stays
  }
  return true;
}
