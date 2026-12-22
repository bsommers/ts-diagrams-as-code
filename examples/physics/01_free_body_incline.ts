/**
 * Free-body diagram of a block at rest on a rough incline.
 *
 * The 5 kg block sits on a 30 degree plane. Gravity, the normal force and static friction are
 * drawn from the block's centre of mass, with the weight resolved into components along and
 * normal to the plane.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyInt, pyRepr } from "../../src/py/format.js";
import { pyCos, pyDegrees, pyHypot, pyRadians, pySin, pyTan } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyG } from "./_fmt.js";

type Pt = [number, number];

const THETA = pyRadians(30.0);
const [MASS, G] = [5.0, 9.81];
const SCALE = 3.0; // px per newton
const INK = "#111111";
const BLUE = "#1F2F57";
const RED = "#9C2F2F";
const GREEN = "#2E6B3F";
const FINE = new Style({ fill: "none", stroke: "#222222", strokeWidth: 0.9 });
const f2 = (x: number): string => pyFormatFixed(x, 2);
const f1 = (x: number): string => pyFormatFixed(x, 1);

/** Pixel vector (y down) of a given length at an angle measured counter-clockwise from +x. */
function vec(angleFromX: number, length: number): Pt {
  return [length * pyCos(angleFromX), -length * pySin(angleFromX)];
}

function add(p: Pt, v: Pt, k = 1.0): Pt {
  return [p[0] + k * v[0], p[1] + k * v[1]];
}

function arrow(diag: Diagram, p: Pt, q: Pt, color: string, width = 2.2, dash = false, head = "stealth"): void {
  const opts: Record<string, unknown> = { routing: "direct", width, color, head };
  if (dash) opts["style"] = "dashed";
  diag.connect(p, q, opts);
}

export function diagram(): Diagram {
  const w = MASS * G;
  const n = w * pyCos(THETA);
  const f = w * pySin(THETA); // static friction balances the downslope component
  const muMin = pyTan(THETA);

  const foot: Pt = [70.0, 420.0];
  const run = 560.0;
  const top: Pt = [foot[0] + run, foot[1] - run * pyTan(THETA)];
  const corner: Pt = [top[0], foot[1]];
  const up: Pt = [pyCos(THETA), -pySin(THETA)]; // up the slope (pixels)
  const nrm: Pt = [-pySin(THETA), -pyCos(THETA)]; // outward normal (pixels)

  const side = 90.0;
  const s0 = 330.0;
  const base = add(foot, up, s0);
  const centre = add(add(base, nrm, side / 2), up, 0);
  const corners = [add(base, up, -side / 2), add(base, up, side / 2)];
  const block = [corners[0]!, corners[1]!, add(corners[1]!, nrm, side), add(corners[0]!, nrm, side)];

  return Diagram.run("Free-body diagram on an incline", { theme: "paper" }, (diag) => {
    // Hatched ground under the plane and the wedge itself.
    diag.polygon([foot, corner, top], { style: new Style({ fill: "#EEF0F4", stroke: INK, strokeWidth: 1.6 }), z: -2 });
    const marks: string[] = [];
    const length = pyHypot(top[0] - foot[0], top[1] - foot[1]);
    for (let i = 1; i < pyInt(Math.floor(length / 14)); i++) {
      const p = add(foot, up, i * 14.0);
      marks.push(`M ${f2(p[0])} ${f2(p[1])} L ${f2(p[0] - 7)} ${f2(p[1] + 9)}`);
    }
    diag.path(marks.join(" "), { style: FINE });
    diag.polygon(block, { style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.8 }), z: 0 });
    diag.point(centre[0], centre[1], { dot: true, radius: 3 });

    // Forces from the block's centre of mass.
    arrow(diag, centre, add(centre, [0, 1], w * SCALE), RED); // weight
    arrow(diag, centre, add(centre, nrm, n * SCALE), BLUE); // normal
    arrow(diag, centre, add(centre, up, f * SCALE), GREEN); // friction
    // Components of the weight, dashed.
    const wperp = add(centre, nrm, -n * SCALE);
    const wpar = add(centre, up, -f * SCALE);
    arrow(diag, centre, wperp, RED, 1.2, true);
    arrow(diag, centre, wpar, RED, 1.2, true);
    const wTip = add(centre, [0, 1], w * SCALE);
    diag.polyline([wperp, wTip], { style: new Style({ stroke: "#888888", strokeWidth: 0.8, dash: "3,3" }) });
    diag.polyline([wpar, wTip], { style: new Style({ stroke: "#888888", strokeWidth: 0.8, dash: "3,3" }) });

    const lab = (text: string, p: Pt, anchor: string, size = 14, color = INK): void => {
      diag.text(text, { size, color }).at(p[0], p[1], anchor);
    };

    lab(`$mg = ${f1(w)}\\,\\mathrm{N}$`, add(wTip, [1, 0], 12), "left_center", 14, RED);
    lab(`$N = mg\\cos\\theta = ${f1(n)}\\,\\mathrm{N}$`, add(centre, nrm, n * SCALE + 6), "bottom_right", 14, BLUE);
    lab(`$f = mg\\sin\\theta = ${f1(f)}\\,\\mathrm{N}$`, add(add(centre, up, f * SCALE + 12), nrm, 22), "bottom_left", 14, GREEN);
    lab("$mg\\cos\\theta$", add(wperp, nrm, -4), "top_right", 12, RED);
    lab("$mg\\sin\\theta$", add(wpar, up, -4), "top_right", 12, RED);

    // Angle arc at the foot of the incline.
    const r = 90.0;
    const a0: Pt = [foot[0] + r, foot[1]];
    const a1 = add(foot, up, r);
    diag.path(`M ${f2(a0[0])} ${f2(a0[1])} A ${pyRepr(r)} ${pyRepr(r)} 0 0 0 ${f2(a1[0])} ${f2(a1[1])}`, { style: FINE });
    lab("$\\theta$", [foot[0] + r + 14, foot[1] - 14], "center", 15);
    // Axes tilted with the plane.

    diag
      .text(
        `$m = ${pyG(MASS)}\\,\\mathrm{kg}$, $\\theta = ${pyG(pyDegrees(THETA))}^\\circ$, $g = ${pyRepr(G)}$ m/s$^2$\n` +
          `At rest: $N = mg\\cos\\theta$ and $f = mg\\sin\\theta$,\n` +
          `so $\\mu_s \\geq \\tan\\theta = ${f2(muMin)}$.`,
        { size: 13 },
      )
      .at(corner[0] + 30, 230, "top_left");
    diag.caption(
      "**Figure 1:** Forces on a block at rest on a rough incline; the weight is resolved along and normal to the plane",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
