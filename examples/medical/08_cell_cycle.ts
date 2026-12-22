/** Cell cycle (medical domain): phases as arcs of a ring, with checkpoints and the G0 exit. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyInt, pySum } from "../../src/py/format.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const RED = "#B03A3A";
const [CX, CY, R_OUT, R_IN] = [380.0, 330.0, 170.0, 105.0];
const PHASES: [string, number, string, string][] = [
  // name, hours, fill, note
  ["G1", 11.0, "#CFE0F3", "growth, normal function"],
  ["S", 8.0, "#F4D9A8", "DNA replication"],
  ["G2", 4.0, "#D7EBCB", "growth, prepares for division"],
  ["M", 1.0, "#F0C4C4", "mitosis and cytokinesis"],
];
const TOTAL = pySum(PHASES.map((p) => p[1]));

/** Point at radius r and clockwise angle theta (degrees, 0 = top). */
function polar(r: number, theta: number): Pt {
  const a = pyRadians(theta);
  return [CX + r * pySin(a), CY - r * pyCos(a)];
}

function arcPoly(a0: number, a1: number, r0: number, r1: number, step = 3.0): Pt[] {
  const n = Math.max(2, pyInt((a1 - a0) / step));
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i < n + 1; i++) outer.push(polar(r1, a0 + ((a1 - a0) * i) / n));
  for (let i = 0; i < n + 1; i++) inner.push(polar(r0, a1 - ((a1 - a0) * i) / n));
  return [...outer, ...inner];
}

export function diagram(): Diagram {
  return Diagram.run("Cell cycle", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    let angle = 0.0;
    const spans = new Map<string, [number, number]>();
    for (const [name, hours, fill] of PHASES) {
      const span = (360.0 * hours) / TOTAL;
      spans.set(name, [angle, angle + span]);
      diag.polygon(arcPoly(angle, angle + span, R_IN, R_OUT), { style: new Style({ fill, stroke: INK, strokeWidth: 1.6 }) });
      const mid = angle + span / 2;
      if (name !== "M") {
        const p = polar((R_IN + R_OUT) / 2, mid);
        diag.text(`**${name}**\n${String(hours)} h`, { size: 15 }).at(p[0], p[1], "center");
      }
      angle += span;
    }
    diag.text("**Interphase**\nG1 + S + G2\n23 h", { size: 14 }).at(CX, CY - 10, "center");
    diag.text("**M**  1 h", { size: 14 }).at(CX, CY + 50, "center");
    // Direction of progress: clockwise arrow just outside the ring.
    diag.connect(polar(R_OUT + 14, 100), polar(R_OUT + 14, 130), { routing: "direct", width: 1.8, color: INK, head: "stealth" });
    // Phase notes (radial leaders to labels outside the ring).
    for (const [name, ang, side] of [["G1", 80, 1], ["S", 225, -1], ["G2", 305, -1]] as const) {
      const text = `${name}: ${PHASES[PHASES.map((p) => p[0]).indexOf(name)]![3]}`;
      k.leader(polar(R_OUT - 4, ang), polar(R_OUT + 40, ang), text, { anchor: side > 0 ? "left_center" : "right_center" });
    }
    const mSpan = spans.get("M")!;
    const mMid = pySum(mSpan) / 2;
    k.leader(polar(R_OUT - 3, mMid), polar(R_OUT + 40, mMid), "M: mitosis and cytokinesis", { anchor: "bottom_left" });
    // Checkpoints: red bars across the ring with labelled leaders.
    const checkpoints: [number, string, Pt, string][] = [
      [spans.get("G1")![1], "G1/S checkpoint (DNA intact? cell large enough?)", [CX + 150, CY + R_OUT + 60], "left_center"],
      [spans.get("G2")![1], "G2/M checkpoint (DNA fully replicated?)", [CX - 135, CY - R_OUT - 52], "right_center"],
    ];
    for (const [ang, text, end, anchor] of checkpoints) {
      const [a, b] = [polar(R_IN - 8, ang), polar(R_OUT + 8, ang)];
      diag.path(`M ${ff(a[0], 1)} ${ff(a[1], 1)} L ${ff(b[0], 1)} ${ff(b[1], 1)}`, {
        style: new Style({ fill: "none", stroke: RED, strokeWidth: 3.2 }), z: 3,
      });
      k.leader(b, end, text, { anchor, dot: false });
    }
    // Exit to quiescence from G1 (a branch off the ring).
    const [g0a, g0b] = [polar(R_OUT + 4, 35), polar(R_OUT + 52, 35)];
    diag.connect(g0a, g0b, { routing: "direct", width: 1.6, color: INK, head: "stealth", style: "dashed" });
    diag.text("$G_0$ (quiescent)", { size: 12 }).at(g0b[0] + 6, g0b[1] - 2, "left_center");
    diag.caption(
      "**Figure 8:** The cell cycle. Interphase (G1, S, G2) takes 23 h of a 24-h cycle and mitosis (M) 1 h; arc length is proportional to duration.\n" +
        "Red bars mark checkpoints where the cycle halts if DNA is damaged or incomplete",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
