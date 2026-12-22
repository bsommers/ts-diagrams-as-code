/** Extrude, revolve and sweep (CAD domain): a 2D profile turned into a solid three ways. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyMod, pyRepr as r, pySum } from "../../src/py/format.js";
import { pyCos, pyHypot, pyPow, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [C30, S30] = [pyCos(pyRadians(30)), pySin(pyRadians(30))];
const SC = 2.3; // px per mm
const PANEL = 440.0;
const TAU = 2 * Math.PI;

type P3 = [number, number, number];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

/** Python `f"{x:,.0f}"` with the commas replaced by a thin space, as the script does. */
/** Python `f"{x:,.0f}"`. */
const thousands = (x: number): string => ff(x, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function makeIso(ox: number, oy: number): (x: number, y: number, z: number) => Pt {
  return (x, y, z) => [ox + (x - z) * C30 * SC, oy + (-y + (x + z) * S30) * SC];
}

function arrow(diag: Diagram, a: Pt, b: Pt, color = INK): void {
  let [ux, uy] = [b[0] - a[0], b[1] - a[1]];
  const n = pyHypot(ux, uy);
  [ux, uy] = [ux / n, uy / n];
  diag.path(`M ${ff(a[0], 1)} ${ff(a[1], 1)} L ${ff(b[0], 1)} ${ff(b[1], 1)}`, { style: new Style({ fill: "none", stroke: color, strokeWidth: 1.8 }) });
  const [px, py] = [-uy, ux];
  const tip = b;
  diag.path(
    `M ${ff(tip[0], 1)} ${ff(tip[1], 1)} L ${ff(tip[0] - ux * 11 + px * 5, 1)} ${ff(tip[1] - uy * 11 + py * 5, 1)} ` +
      `L ${ff(tip[0] - ux * 11 - px * 5, 1)} ${ff(tip[1] - uy * 11 - py * 5, 1)} Z`,
    { style: new Style({ fill: color, stroke: color, strokeWidth: 0.5 }) },
  );
}

function extrude(diag: Diagram, k: Draft, x0: number): void {
  const L: [number, number][] = [[0, 0], [36, 0], [36, 12], [12, 12], [12, 30], [0, 30]]; // profile in the x-z plane
  const h = 22.0;
  // 2D sketch.
  const s2 = 2.6;
  const sk: Pt[] = L.map(([x, z]): Pt => [x0 + 20 + x * s2, 210 + z * s2]);
  diag.polygon(sk, { style: new Style({ fill: "#E6EEF8", stroke: INK, strokeWidth: 2.0 }) });
  k.dimension(sk[0]!, sk[1]!, "$36$", { offset: -22, side: 1 });
  diag.text("Sketch", { size: 12 }).at(x0 + 20 + 18 * s2, 300, "center");
  arrow(diag, [x0 + 130, 250], [x0 + 168, 250]);
  diag.text(`extrude\n${g(h)} mm`, { size: 11 }).at(x0 + 149, 280, "center");
  const iso = makeIso(x0 + 300, 300);
  let acc = 0;
  for (let i = 0; i < L.length; i++) acc += L[i]![0] * L[(i + 1) % L.length]![1] - L[(i + 1) % L.length]![0] * L[i]![1];
  const area = 0.5 * acc;
  const sign = area > 0 ? 1 : -1;
  const faces: [number, Pt[], string][] = [];
  for (let i = 0; i < L.length; i++) {
    const [[ax, az], [bx, bz]] = [L[i]!, L[(i + 1) % L.length]!];
    const [nx, nz] = [sign * (bz - az), -sign * (bx - ax)];
    if (nx + nz > 0) {
      // faces the viewer
      const quad = [iso(ax, 0, az), iso(bx, 0, bz), iso(bx, h, bz), iso(ax, h, az)];
      faces.push([(ax + bx + az + bz) / 2, quad, Math.abs(nx) > Math.abs(nz) ? "#B9C9DE" : "#D3DEEC"]);
    }
  }
  for (const [, quad, col] of [...faces].sort((p, q) => p[0] - q[0])) {
    diag.polygon(quad, { style: new Style({ fill: col, stroke: INK, strokeWidth: 1.6 }) });
  }
  diag.polygon(L.map(([x, z]) => iso(x, h, z)), { style: new Style({ fill: "#EAF0F8", stroke: INK, strokeWidth: 1.8 }) });
  diag.text("1  Extrude", { size: 15 }).at(x0 + 160, 60, "center");
  diag.text(`profile area $= ${g(Math.abs(area))}$ mm$^2$, volume $= ${thousands(Math.abs(area) * h)}$ mm$^3$`.replaceAll(",", "\\,"), { size: 11 }).at(x0 + 160, 420, "center");
}

function ellipsePts(iso: (x: number, y: number, z: number) => Pt, rad: number, y: number, n = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) out.push(iso(rad * pyCos((i / n) * TAU), y, rad * pySin((i / n) * TAU)));
  return out;
}

function revolve(diag: Diagram, k: Draft, x0: number): void {
  const bands: [number, number, number, number][] = [[0, 8, 16, 16], [8, 34, 9, 9], [34, 42, 9, 5]]; // y0, y1, r0, r1
  // 2D half profile, axis on the left.
  const s2 = 3.0;
  const ax = x0 + 40;
  const baseY = 330.0;
  const prof: Pt[] = [
    [ax, baseY], [ax + 16 * s2, baseY], [ax + 16 * s2, baseY - 8 * s2], [ax + 9 * s2, baseY - 8 * s2],
    [ax + 9 * s2, baseY - 34 * s2], [ax + 5 * s2, baseY - 42 * s2], [ax, baseY - 42 * s2],
  ];
  diag.polygon(prof, { style: new Style({ fill: "#E6EEF8", stroke: INK, strokeWidth: 2.0 }) });
  k.centerline([ax, baseY + 14], [ax, baseY - 42 * s2 - 14]);
  diag.text("Sketch + axis", { size: 12 }).at(ax + 30, baseY - 42 * s2 - 30, "center");
  k.dimension([ax, baseY], [ax + 16 * s2, baseY], "$16$", { offset: 26, side: 1 });
  arrow(diag, [x0 + 130, 250], [x0 + 168, 250]);
  diag.text("revolve\n$360^\\circ$", { size: 11 }).at(x0 + 149, 280, "center");
  const iso = makeIso(x0 + 300, 330);
  for (const [y0, y1, r0, r1] of bands) {
    const low = ellipsePts(iso, r0, y0);
    const high = ellipsePts(iso, r1, y1);
    // Outline path: left tangent, bottom front arc, right tangent, top back arc.
    let li = 0;
    let ri = 0;
    low.forEach((p, i) => {
      if (p[0] < low[li]![0]) li = i;
      if (p[0] > low[ri]![0]) ri = i;
    });
    const n = low.length;
    // front arc = points with larger screen y between li and ri.
    const arc = (pts: Pt[], a: number, b: number): Pt[] => {
      const seq: Pt[] = [];
      for (let j = 0; j < pyMod(b - a, n) + 1; j++) seq.push(pts[pyMod(a + j, n)]!);
      const other: Pt[] = [];
      for (let j = 0; j < pyMod(a - b, n) + 1; j++) other.push(pts[pyMod(b + j, n)]!);
      if (pySum(seq.map((p) => p[1])) > pySum(other.map((p) => p[1]))) return seq;
      const rev: Pt[] = [];
      for (let j = 0; j < pyMod(a - b, n) + 1; j++) rev.push(pts[pyMod(a - j, n)]!);
      return rev;
    };
    const bottom = arc(low, li, ri);
    const top = arc(high, ri, li);
    const poly = [...bottom, ...top];
    diag.polygon(poly, { style: new Style({ fill: "#C9D6E8", stroke: INK, strokeWidth: 1.6 }) });
    diag.polygon(high, { style: new Style({ fill: "#EAF0F8", stroke: INK, strokeWidth: 1.6 }) });
  }
  k.centerline(iso(0, -6, 0), iso(0, 52, 0));
  diag.text("2  Revolve", { size: 15 }).at(x0 + 160, 60, "center");
  const vol = Math.PI * (pyPow(16, 2) * 8 + pyPow(9, 2) * 26 + (8 / 3) * (81 + 45 + 25));
  diag.text(`volume $= ${thousands(vol)}$ mm$^3$ (Pappus / disc sum)`.replaceAll(",", "\\,"), { size: 11 }).at(x0 + 160, 420, "center");
}

function sweep(diag: Diagram, k: Draft, x0: number): void {
  const [rho, Rb, lead] = [5.0, 36.0, 34.0];
  // 2D sketch: the circular profile and the path in plan.
  const [cx, cy] = [x0 + 50, 210];
  diag.path(`M ${ff(cx - rho * 4, 1)} ${cy} a ${r(rho * 4)} ${r(rho * 4)} 0 1 0 ${r(rho * 8)} 0 a ${r(rho * 4)} ${r(rho * 4)} 0 1 0 ${r(-rho * 8)} 0`, {
    style: new Style({ fill: "#E6EEF8", stroke: INK, strokeWidth: 2.0 }),
  });
  diag.text("Profile $\\emptyset10$", { size: 12 }).at(cx, cy + 38, "center");
  diag.path(`M ${r(cx - 30)} ${cy + 80} L ${r(cx - 30)} ${cy + 105} A 40 40 0 0 0 ${r(cx + 10)} ${cy + 145} L ${r(cx + 40)} ${cy + 145}`, {
    style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4, dash: "6,3" }),
  });
  diag.text("Path", { size: 12 }).at(cx + 56, cy + 128, "left_center");
  arrow(diag, [x0 + 130, 250], [x0 + 168, 250]);
  diag.text("sweep\nalong path", { size: 11 }).at(x0 + 149, 280, "center");
  const iso = makeIso(x0 + 290, 300);
  const path: P3[] = [];
  for (let j = 0; j < 21; j++) path.push([0.0, 0.0, Rb + lead - (lead * j) / 20]);
  for (let j = 1; j < 31; j++) {
    const a = pyRadians(180 + (90 * j) / 30);
    path.push([Rb + Rb * pyCos(a), 0.0, Rb + Rb * pySin(a)]);
  }
  for (let j = 1; j < 21; j++) path.push([Rb + (lead * j) / 20, 0.0, 0.0]);
  const discs: [number, number, Pt[]][] = [];
  path.forEach((p, i) => {
    const [q0, q1] = [path[Math.max(i - 1, 0)]!, path[Math.min(i + 1, path.length - 1)]!];
    let t: P3 = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]];
    const tn = Math.sqrt(pySum(t.map((c) => c * c)));
    t = t.map((c) => c / tn) as P3;
    const nvec: P3 = [t[1] * 0 - t[2] * 1, 0.0, t[0] * 1]; // t x (0,1,0) = (-tz, 0, tx)
    const ring: Pt[] = [];
    for (let m = 0; m < 24; m++) {
      const ph = (m / 24) * TAU;
      ring.push(iso(p[0] + rho * pyCos(ph) * nvec[0], rho * pySin(ph), p[2] + rho * pyCos(ph) * nvec[2]));
    }
    discs.push([p[0] + p[2], i, ring]);
  });
  discs.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  for (const [, i, ring] of discs) {
    const end = i === 0 || i === path.length - 1;
    diag.polygon(ring, { style: new Style({ fill: !end ? "#C9D6E8" : "#EAF0F8", stroke: end ? INK : "#7F93B0", strokeWidth: end ? 1.6 : 0.5 }) });
  }
  diag.text("3  Sweep", { size: 15 }).at(x0 + 160, 60, "center");
  const length = 2 * lead + (Math.PI * Rb) / 2;
  diag.text(`path length $= ${ff(length, 1)}$ mm; volume $= ${thousands(Math.PI * pyPow(rho, 2) * length)}$ mm$^3$`.replaceAll(",", "\\,"), { size: 11 }).at(x0 + 160, 420, "center");
}

export function diagram(): Diagram {
  return Diagram.run("Extrude, revolve and sweep", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    extrude(diag, k, 0.0);
    revolve(diag, k, PANEL);
    sweep(diag, k, 2 * PANEL);
    for (const i of [1, 2]) {
      diag.path(`M ${r(i * PANEL - 12)} 50 L ${r(i * PANEL - 12)} 440`, { style: new Style({ fill: "none", stroke: "#C5CBD8", strokeWidth: 0.8, dash: "4,4" }) });
    }
    diag.caption("**Figure 8:** Feature operations turn a 2D profile into a solid by extruding it, revolving it about an axis or sweeping it along a path", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
