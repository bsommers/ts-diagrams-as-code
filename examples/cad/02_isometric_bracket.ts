/** Isometric view of an L-bracket (CAD domain): shaded faces, bore ellipses, dimensions and an axis triad. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyRepr as r } from "../../src/py/format.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, D, H, T_, DH] = [80.0, 50.0, 45.0, 10.0, 10.0]; // mm
const HOLE_X = [W * 0.25, W * 0.75];
const S = 3.6;
const [C30, S30] = [pyCos(pyRadians(30)), pySin(pyRadians(30))];
const INK = "#1F2F57";
const ORIGIN: Pt = [330.0, 150.0];
const TAU = 2 * Math.PI;

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function iso(x: number, y: number, z: number): Pt {
  return [ORIGIN[0] + (x - z) * C30 * S, ORIGIN[1] + (-y + (x + z) * S30) * S];
}

export function diagram(): Diagram {
  const hz = (T_ + D) / 2.0;
  const face = (c: string): Style => new Style({ fill: c, stroke: INK, strokeWidth: 1.8 });
  return Diagram.run("Isometric view of an L-bracket", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    // End cap at x = W (profile in z-y), then the tops and the +z faces.
    const prof: [number, number][] = [[0, 0], [D, 0], [D, T_], [T_, T_], [T_, H], [0, H]];
    diag.polygon(prof.map(([z, y]) => iso(W, y, z)), { style: face("#B9C9DE") });
    diag.polygon([iso(0, H, 0), iso(W, H, 0), iso(W, H, T_), iso(0, H, T_)], { style: face("#EAF0F8") });
    diag.polygon([iso(0, T_, T_), iso(W, T_, T_), iso(W, T_, D), iso(0, T_, D)], { style: face("#EAF0F8") });
    diag.polygon([iso(0, H, T_), iso(W, H, T_), iso(W, T_, T_), iso(0, T_, T_)], { style: face("#D3DEEC") });
    diag.polygon([iso(0, T_, D), iso(W, T_, D), iso(W, 0, D), iso(0, 0, D)], { style: face("#D3DEEC") });
    // Holes: ellipses (circles in the x-z plane) with a shaded bore.
    for (const hx of HOLE_X) {
      const ring: Pt[] = [];
      for (let a = 0; a < 24; a++) {
        ring.push(iso(hx! + (DH / 2) * pyCos((a / 24) * TAU), T_, hz + (DH / 2) * pySin((a / 24) * TAU)));
      }
      diag.polygon(ring, { style: new Style({ fill: "#8FA2BD", stroke: INK, strokeWidth: 1.6 }) });
      k.centerline(iso(hx!, T_, hz - 9), iso(hx!, T_, hz + 9));
      k.centerline(iso(hx! - 9, T_, hz), iso(hx! + 9, T_, hz));
    }
    // Dimensions.
    k.dimension(iso(0, 0, D), iso(W, 0, D), `$${g(W)}$`, { offset: 26, side: 1 });
    k.dimension(iso(W, 0, D), iso(W, 0, 0), `$${g(D)}$`, { offset: 26, side: 1 });
    k.dimension(iso(W, 0, 0), iso(W, H, 0), `$${g(H)}$`, { offset: 30, side: 1 });
    k.dimension(iso(0, T_, D), iso(0, 0, D), `$${g(T_)}$`, { offset: 30, side: 1 });
    k.leader(iso(HOLE_X[0]!, T_, hz - 2), [iso(0, 0, D)[0] - 105, iso(0, T_, D)[1] - 70], `2 $\\times$ $\\emptyset${g(DH)}$ THRU`, { anchor: "right_center" });
    k.leader(iso(0, H, 0.5 * T_), [iso(0, H, 0)[0] - 60, iso(0, H, 0)[1] - 42], `wall $t = ${g(T_)}$`, { anchor: "right_center" });
    // Axis triad.
    const o: Pt = [90.0, 330.0];
    for (const [lab, v] of [["$x$", [C30, S30]], ["$z$", [-C30, S30]], ["$y$", [0, -1]]] as const) {
      const e: Pt = [o[0] + v[0] * 34, o[1] + v[1] * 34];
      k.d.path(`M ${r(o[0])} ${r(o[1])} L ${ff(e[0], 1)} ${ff(e[1], 1)}`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }) });
      diag.text(lab, { size: 12 }).at(e[0] + v[0] * 9, e[1] + v[1] * 9, "center");
    }
    diag.text("All dimensions in mm", { size: 12 }).at(40, 400, "left_center");
    diag.caption("**Figure 2:** Isometric view of the L-bracket; the same parameters as Figure 1 give every edge length", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
