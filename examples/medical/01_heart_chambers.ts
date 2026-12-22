/** Heart chambers and blood flow (medical domain): anterior view with the two circulations colour coded. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const BLUE = "#3A5FA8";
const RED = "#B03A3A";
const BLUE_FILL = "#C9D6EE";
const RED_FILL = "#F0C9C9";

/** A vessel: an inked outer stroke with a pale core, drawn behind the chambers. */
function tube(k: Draft, pts: Pt[], fill: string, width = 18): void {
  k.smoothOpen(pts, { stroke: INK, width: width + 3.2, z: -4 });
  k.smoothOpen(pts, { stroke: fill, width, z: -3 });
}

/** A flow line along a vessel centre line, optionally ending in an arrowhead. */
function flow(diag: Diagram, pts: Pt[], color: string, head = true, width = 2.6): void {
  new Draft(diag).smoothOpen(pts, { stroke: color, width, z: 4 });
  if (head) diag.connect(pts[pts.length - 2]!, pts[pts.length - 1]!, { routing: "direct", width, color, head: "stealth", z: 4 });
}

/** Two valve cusps hinged on the annulus, bowing out and meeting at `tip` in the ventricle. */
function leaflets(diag: Diagram, annulus: [Pt, Pt], tip: Pt): void {
  const [[x1, y1], [x2, y2]] = annulus;
  const [tx, ty] = tip;
  for (const [hx, hy, bow] of [[x1, y1, 5], [x2, y2, -5]] as const) {
    diag.path(`M ${hx} ${hy} Q ${pyRepr((hx + tx) / 2 + bow)} ${pyRepr((hy + ty) / 2 - 3)} ${tx} ${ty}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 3.0 }), z: 5,
    });
  }
}

export function diagram(): Diagram {
  return Diagram.run("Heart chambers and blood flow", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    // Vessel centre lines: the tubes and the flow arrows share them.
    const svc: Pt[] = [[262, 80], [262, 140], [264, 215]];
    const ivc: Pt[] = [[262, 505], [262, 410], [264, 330], [268, 290]];
    const paTrunk: Pt[] = [[352, 400], [358, 330], [364, 255], [370, 205]];
    const paR: Pt[] = [[370, 205], [350, 168], [318, 142]];
    const paL: Pt[] = [[370, 205], [386, 160], [406, 112]];
    const ao: Pt[] = [[432, 410], [432, 330], [434, 245], [444, 178], [480, 130], [542, 126], [596, 156]];
    const pvUp: Pt[] = [[650, 238], [606, 242], [555, 248]];
    const pvLo: Pt[] = [[650, 290], [606, 286], [552, 282]];
    for (const pts of [svc, ivc, paTrunk, paR, paL]) tube(k, pts, BLUE_FILL);
    for (const pts of [ao, pvUp, pvLo]) tube(k, pts, RED_FILL);
    // Ventricles: the left one carries the apex; the septum is their shared border.
    k.smoothClosed([[398, 304], [462, 298], [522, 318], [540, 384], [514, 456], [462, 512],
      [414, 534], [410, 450], [404, 372]], { fill: RED_FILL, width: 1.8 });
    k.smoothClosed([[292, 322], [340, 298], [398, 304], [404, 372], [410, 450], [414, 534],
      [370, 500], [322, 450], [296, 388]], { fill: BLUE_FILL, width: 1.8 });
    // Atria sit on top of the ventricles.
    k.smoothClosed([[224, 205], [268, 184], [314, 204], [326, 252], [312, 302], [270, 320],
      [230, 292], [214, 248]], { fill: BLUE_FILL, width: 1.8 }); // right atrium
    k.smoothClosed([[468, 218], [512, 202], [556, 218], [574, 256], [556, 296], [514, 308],
      [476, 292], [462, 254]], { fill: RED_FILL, width: 1.8 }); // left atrium
    // Atrioventricular valves: cusps hinged on each annulus.
    leaflets(diag, [[278, 311], [322, 311]], [300, 340]);
    leaflets(diag, [[478, 306], [534, 306]], [506, 334]);
    // Blood flow: vessels in, through the valves, out.
    flow(diag, [[262, 88], [262, 140], [264, 205]], BLUE);
    flow(diag, [[262, 498], [262, 410], [264, 350], [266, 326]], BLUE);
    flow(diag, [[298, 258], [302, 318], [326, 378]], BLUE);
    flow(diag, paTrunk, BLUE, false);
    flow(diag, paR, BLUE);
    flow(diag, paL, BLUE);
    flow(diag, [[652, 238], [606, 242], [560, 248]], RED);
    flow(diag, [[652, 290], [606, 286], [558, 282]], RED);
    flow(diag, [[514, 262], [506, 318], [486, 384]], RED);
    flow(diag, [[438, 420], [432, 330], [434, 245], [444, 178], [480, 130], [542, 126], [596, 156]], RED);
    // Labels (left column, right column); no leader crosses a vessel.
    const [L, R] = [150, 690];
    k.leader([240, 214], [L, 175], "Right atrium", { anchor: "right_center" });
    k.leader([279, 311], [L, 255], "Tricuspid valve", { anchor: "right_center" });
    k.leader([258, 100], [L, 100], "Superior vena cava", { anchor: "right_center" });
    k.leader([258, 470], [L, 470], "Inferior vena cava", { anchor: "right_center" });
    k.leader([330, 450], [300, 548], "Right ventricle", { anchor: "right_center" });
    k.leader([382, 150], [362, 62], "Pulmonary artery (to lungs)", { anchor: "bottom_center" });
    k.leader([552, 226], [R, 190], "Left atrium", { anchor: "left_center" });
    k.leader([534, 306], [R, 352], "Mitral valve", { anchor: "left_center" });
    k.leader([516, 420], [R, 430], "Left ventricle", { anchor: "left_center" });
    k.leader([412, 450], [412, 566], "Septum", { anchor: "top_center" });
    k.leader([488, 127], [R, 76], "Aorta", { anchor: "left_center" });
    diag.text("from lungs", { size: 11, color: RED }).at(650, 262, "bottom_center");
    diag.text("to body", { size: 11, color: RED }).at(606, 176, "left_center");
    diag.text("to right lung", { size: 11, color: BLUE }).at(312, 126, "bottom_center");
    // Key.
    diag.polygon([[130, 615], [150, 615], [150, 627], [130, 627]], { style: new Style({ fill: BLUE_FILL, stroke: INK, strokeWidth: 0.8 }) });
    diag.text("Deoxygenated blood", { size: 12 }).at(158, 621, "left_center");
    diag.polygon([[330, 615], [350, 615], [350, 627], [330, 627]], { style: new Style({ fill: RED_FILL, stroke: INK, strokeWidth: 0.8 }) });
    diag.text("Oxygenated blood", { size: 12 }).at(358, 621, "left_center");
    diag.caption(
      "**Figure 1:** Anterior view of the heart. Deoxygenated blood enters the right atrium, passes the\n" +
        "tricuspid valve to the right ventricle and leaves by the pulmonary artery; oxygenated blood returns to\n" +
        "the left atrium, crosses the mitral valve to the left ventricle and leaves by the aorta",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
