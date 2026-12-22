/** A pin-jointed truss solved by the method of joints (Gaussian elimination on the joint equilibrium equations). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyHypot, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [BAY, H] = [4.0, (4.0 * Math.sqrt(3)) / 2]; // metres; equilateral triangles
const NODES: Record<string, Pt> = { A: [0.0, 0.0], B: [BAY, 0.0], C: [2 * BAY, 0.0], D: [BAY / 2, H], E: [1.5 * BAY, H] };
const MEMBERS: [string, string][] = [["A", "B"], ["B", "C"], ["A", "D"], ["D", "B"], ["B", "E"], ["E", "C"], ["D", "E"]];
const LOADS: Record<string, Pt> = { D: [0.0, -30.0], E: [0.0, -10.0] }; // kN (x, y)
const PX = 62.0; // pixels per metre
const [RED, BLUE, INK, GREY] = ["#9C2F2F", "#1F2F57", "#111111", "#666666"];

/** Gaussian elimination with partial pivoting for a square system. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r !== c) {
        const f = m[r]![c]! / m[c]![c]!;
        m[r] = m[r]!.map((x, k) => x - f * m[c]![k]!);
      }
    }
  }
  return Array.from({ length: n }, (_, i) => m[i]![n]! / m[i]![i]!);
}

function memberForces(): [number[], number[]] {
  const names = Object.keys(NODES);
  const unknowns = MEMBERS.length + 3; // members, then Ax, Ay, Cy
  const rows: number[][] = [];
  const rhs: number[] = [];
  for (const j of names) {
    const rx: number[] = new Array<number>(unknowns).fill(0.0);
    const ry: number[] = new Array<number>(unknowns).fill(0.0);
    MEMBERS.forEach(([p, q], i) => {
      if (j === p || j === q) {
        const o = j === p ? q : p;
        const [dx, dy] = [NODES[o]![0] - NODES[j]![0], NODES[o]![1] - NODES[j]![1]];
        const d = pyHypot(dx, dy);
        [rx[i], ry[i]] = [dx / d, dy / d]; // tension pulls the joint toward the other end
      }
    });
    if (j === "A") [rx[MEMBERS.length], ry[MEMBERS.length + 1]] = [1.0, 1.0];
    if (j === "C") ry[MEMBERS.length + 2] = 1.0;
    const [fx, fy] = LOADS[j] ?? [0.0, 0.0];
    rows.push(rx, ry);
    rhs.push(-fx, -fy);
  }
  const x = solve(rows, rhs);
  return [x.slice(0, MEMBERS.length), x.slice(MEMBERS.length)];
}

export function diagram(): Diagram {
  const [forces, [ax, ay, cy]] = memberForces() as [number[], [number, number, number]];
  const [ox, oy] = [120.0, 400.0];
  const pt: Record<string, Pt> = {};
  for (const [k, [x, y]] of Object.entries(NODES)) pt[k] = [ox + x * PX, oy - y * PX];
  const f0 = (v: number): string => pyFormatFixed(v, 0);
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  return Diagram.run("Truss, method of joints", { theme: "paper" }, (diag) => {
    MEMBERS.forEach(([p, q], idx) => {
      const f = forces[idx]!;
      const col = f > 1e-6 ? BLUE : f < -1e-6 ? RED : GREY;
      diag.polyline([pt[p]!, pt[q]!], { style: new Style({ stroke: col, strokeWidth: 4.0, fill: "none" }), z: 0 });
      const [mx, my] = [(pt[p]![0] + pt[q]![0]) / 2, (pt[p]![1] + pt[q]![1]) / 2];
      const kind = f > 0 ? "T" : "C";
      const side = ({ AD: [-1, 0], DB: [1, 0], BE: [1, 0], EC: [1, 0], AB: [0, 1], BC: [0, 1], DE: [0, 1] } as Record<string, [number, number]>)[p + q]!;
      const anchor = side[0] < 0 ? "right_center" : side[0] > 0 ? "left_center" : "top_center";
      diag.text(`$${f1(Math.abs(f))}$ kN (${kind})`, { size: 13, color: col }).at(mx + side[0] * 16, my + side[1] * 12, anchor);
    });
    for (const [k, [x, y]] of Object.entries(pt)) {
      const ring: Pt[] = [];
      for (let i = 0; i < 16; i++) ring.push([x + 7 * pyCos((2 * Math.PI * i) / 16), y + 7 * pySin((2 * Math.PI * i) / 16)]);
      diag.polygon(ring, { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.6 }), z: 2 });
      const [dxl, dyl] = ({ A: [-18, -14], B: [0, 20], C: [18, -14], D: [-20, -4], E: [20, -4] } as Record<string, [number, number]>)[k]!;
      diag.text(`**${k}**`, { size: 15 }).at(x + dxl, y + dyl, "center");
    }
    // Supports.
    for (const [k, kind] of [["A", "pin"], ["C", "roller"]] as const) {
      const [x, y] = pt[k]!;
      diag.polygon([[x, y + 7], [x - 16, y + 30], [x + 16, y + 30]], { style: new Style({ fill: "#EEF0F4", stroke: INK, strokeWidth: 1.4 }), z: 1 });
      diag.path(kind === "roller" ? `M ${f1(x - 24)} ${f1(y + 36)} h 48` : `M ${f1(x - 24)} ${f1(y + 30)} h 48`, {
        style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }),
      });
    }
    // Applied loads and reactions.
    for (const [k, [, fy]] of Object.entries(LOADS)) {
      const [x, y] = pt[k]!;
      diag.connect([x, y - 8 - Math.abs(fy) * 3.0], [x, y - 8], { routing: "direct", width: 2.6, color: RED, head: "stealth" });
      diag.text(`$${String(Math.abs(fy))}$ kN`, { size: 13, color: RED }).at(x + 10, y - 8 - Math.abs(fy) * 3.0, "left_center");
    }
    for (const [k, [, ry]] of [["A", [ax, ay]], ["C", [0.0, cy]]] as const) {
      const [x, y] = pt[k]!;
      diag.connect([x, y + 80], [x, y + 44], { routing: "direct", width: 2.6, color: "#2E6B3F", head: "stealth" });
      diag.text(`$R_${k} = ${f1(ry)}$ kN`, { size: 13, color: "#2E6B3F" }).at(x + 12, y + 70, "left_center");
    }
    diag.text(`$A_x = ${f0(ax)}$ kN`, { size: 13, color: "#2E6B3F" }).at(pt["A"]![0] - 100, pt["A"]![1] + 6, "left_center");
    diag
      .text("Blue: tension (T). Red: compression (C). Equilateral bays of 4 m; " + "$\\sum F_x = \\sum F_y = 0$ at each joint.", { size: 12 })
      .at(ox, oy + 130, "left_center");
    diag.caption("**Figure 4:** Pin-jointed truss with member forces from the method of joints", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
