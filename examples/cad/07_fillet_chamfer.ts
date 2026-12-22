/** Fillet and chamfer callouts (CAD domain): a hatched section with radii, chamfer sizes and a detail inset. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const S = 5.0;
const [OX, OY] = [90.0, 360.0];
const INK = "#1F2F57";
const RED = "#9C2F2F";
const [W, H, BASE, TOWER] = [70.0, 50.0, 20.0, 30.0]; // overall width, height, base height, tower width
const [R_OUT, R_TIP, R_IN] = [6.0, 2.0, 4.0];
const [C_BASE, C_TOP] = [4.0, 3.0];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

const px = (x: number, y: number): Pt => [OX + x * S, OY - y * S];

function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 14): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n + 1; i++) {
    out.push([cx + r * pyCos(pyRadians(a0 + ((a1 - a0) * i) / n)), cy + r * pySin(pyRadians(a0 + ((a1 - a0) * i) / n))]);
  }
  return out;
}

function profile(): Pt[] {
  const pts: Pt[] = [];
  pts.push(...arc(R_OUT, R_OUT, R_OUT, 180, 270)); // bottom-left fillet
  pts.push([W - C_BASE, 0], [W, C_BASE]); // bottom-right chamfer
  pts.push(...arc(W - R_TIP, BASE - R_TIP, R_TIP, 0, 90)); // fillet at the base's top corner
  pts.push(...arc(TOWER + R_IN, BASE + R_IN, R_IN, 270, 180)); // inside fillet at the step
  pts.push([TOWER, H - C_TOP], [TOWER - C_TOP, H], [0, H]); // tower chamfer, top face
  return pts;
}

export function diagram(): Diagram {
  const pts = profile().map(([x, y]) => px(x, y));
  return Diagram.run("Fillet and chamfer callouts", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    diag.polygon(pts, { style: new Style({ fill: "#DCE6F2", stroke: "none" }), z: -3 });
    k.hatch(pts, { angle: 45, gap: 8 });
    k.outline(pts);
    // Tangent points and centres of the fillets.
    for (const [cx, cy] of [[R_OUT, R_OUT], [W - R_TIP, BASE - R_TIP], [TOWER + R_IN, BASE + R_IN]] as const) {
      const c = px(cx, cy);
      diag.path(`M ${ff(c[0] - 2.5, 1)} ${ff(c[1], 1)} a 2.5 2.5 0 1 0 5 0 a 2.5 2.5 0 1 0 -5 0`, {
        style: new Style({ fill: INK, stroke: INK, strokeWidth: 0.5 }), z: 2,
      });
    }
    const kr = new Draft(diag, { ink: RED });
    // Fillet radii: leader from the centre through the arc.
    kr.radiusDim(px(R_OUT, R_OUT), R_OUT * S, 225, { text: `$R${g(R_OUT)}$`, overshoot: 34 });
    kr.radiusDim(px(W - R_TIP, BASE - R_TIP), R_TIP * S, 45, { text: `$R${g(R_TIP)}$`, overshoot: 34 });
    const tip = px(TOWER + R_IN + R_IN * pyCos(pyRadians(225)), BASE + R_IN + R_IN * pySin(pyRadians(225)));
    kr.leader(tip, [tip[0] + 70, tip[1] - 20], `$R${g(R_IN)}$`);
    // Chamfer callouts.
    k.leader(px(W - C_BASE / 2, C_BASE / 2), [px(W, 0)[0] + 50, px(W, 0)[1] + 54], `chamfer $${g(C_BASE)}\\times45^\\circ$`);
    k.leader(px(TOWER - C_TOP / 2, H - C_TOP / 2), [px(TOWER, H)[0] + 44, px(TOWER, H)[1] - 38], `chamfer $${g(C_TOP)}\\times45^\\circ$`);
    // Overall dimensions, offset well clear.
    k.dimension(px(0, 0), px(W, 0), `$${g(W)}$`, { offset: 70, side: 1 });
    k.dimension(px(0, 0), px(0, H), "", { offset: 44, side: -1 });
    diag.text(`$${g(H)}$`, { size: 11 }).at(OX - 44 - 14, OY - (H * S) / 2, "right_center");
    k.dimension(px(W, 0), px(W, BASE), "", { offset: 40, side: 1 });
    diag.text(`$${g(BASE)}$`, { size: 11 }).at(px(W, 0)[0] + 40 + 12, OY - (BASE * S) / 2 + 0, "left_center");
    // Chamfer detail inset (x 8): the cut legs and the 45 degree angle.
    const [ix, iy, z] = [640.0, 300.0, 14.0];
    const c = C_BASE * z;
    const cut: Pt[] = [[ix, iy], [ix + 120 - c, iy], [ix + 120, iy - c], [ix + 120, iy - 120], [ix, iy - 120]];
    diag.polygon(cut, { style: new Style({ fill: "#DCE6F2", stroke: "none" }), z: -3 });
    k.hatch(cut, { angle: 45, gap: 8 });
    k.outline(cut);
    k.dimension([ix + 120 - c, iy], [ix + 120, iy], `$${g(C_BASE)}$`, { offset: 26, side: 1 });
    k.dimension([ix + 120, iy], [ix + 120, iy - c], "", { offset: 34, side: 1 });
    diag.text(`$${g(C_BASE)}$`, { size: 11 }).at(ix + 120 + 34 + 12, iy - c / 2, "left_center");
    diag.text("$45^\\circ$", { size: 12 }).at(ix + 120 - c - 34, iy + 16, "center");
    diag.text("Detail of the chamfer", { size: 12 }).at(ix + 60, iy - 150, "center");
    diag.text("Section, mm. Red = fillet radii, dots = arc centres.", { size: 12 }).at(OX, 500, "left_center");
    diag.caption(
      "**Figure 7:** Fillet radii and chamfer callouts on a hatched section; every corner treatment is generated from its stated size",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
