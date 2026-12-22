/** Thread detail M10 x 1.5 (CAD domain): axial section of an ISO metric thread. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyRadians, pyTan } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [D, P] = [10.0, 1.5];
const H = (Math.sqrt(3) / 2) * P;
const D2 = D - 0.6495 * P;
const D3 = D - 1.2269 * P;
const D1 = D - 1.0825 * P;
const T30 = pyTan(pyRadians(30));
const S = 150.0; // px per mm
const [X0, R_REF] = [110.0, 3.5];
const Y_REF = 400.0;
const N = 3;
const INK = "#1F2F57";

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

const X = (x: number): number => X0 + x * S;
const Y = (r: number): number => Y_REF - (r - R_REF) * S;

function screwProfile(): Pt[] {
  const [r1, r0] = [D / 2, D3 / 2];
  const f = (r1 - r0) * T30;
  const pts: Pt[] = [];
  for (let i = -1; i < N + 1; i++) {
    const c = i * P;
    pts.push([c - P / 16, r1], [c + P / 16, r1], [c + P / 16 + f, r0], [c + P - P / 16 - f, r0]);
  }
  return pts;
}

function nutProfile(): Pt[] {
  const [r1, r0] = [D / 2, D1 / 2];
  const f = (r1 - r0) * T30;
  const pts: Pt[] = [];
  for (let i = -1; i < N + 1; i++) {
    const c = i * P + P / 2; // tooth tip centred over the screw root
    pts.push([c - P / 8 + 0 - (P / 16) * 0 - P / 16, r0], [c + P / 8 + P / 16 - (P / 16) * 0, r0]);
    pts.push([c + P / 8 + P / 16 + f, r1], [c + P - P / 8 - P / 16 - f, r1]);
  }
  return pts;
}

export function diagram(): Diagram {
  return Diagram.run("Thread detail M10 x 1.5", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    const [xmin, xmax] = [0.0, N * P];
    let sp: Pt[] = screwProfile().map(([x, r]): Pt => [x, r]);
    sp = sp.filter((p) => xmin - P <= p[0] && p[0] <= xmax + P);
    // Clip to the drawn window with straight vertical sides.
    const [win0, win1] = [X(0.0), X(xmax)];
    const screwPx: Pt[] = sp.map(([x, r]): Pt => [X(x), Y(r)]);
    let screwPoly: Pt[] = [[win0 - 0, Y(3.6)], ...screwPx, [X(sp[sp.length - 1]![0]), Y(3.6)]];
    const np = nutProfile();
    const nutPx: Pt[] = np.map(([x, r]): Pt => [X(x), Y(r)]);
    let nutPoly: Pt[] = [[X(np[0]![0]), Y(5.7)], ...nutPx, [X(np[np.length - 1]![0]), Y(5.7)]];

    const clip = (poly: Pt[]): Pt[] => poly.map(([x, y]): Pt => [Math.min(Math.max(x, win0), win1), y]); // keep inside [win0, win1] horizontally by clamping x

    screwPoly = clip(screwPoly);
    nutPoly = clip(nutPoly);
    diag.polygon(screwPoly, { style: new Style({ fill: "#DCE6F2", stroke: "none" }), z: -3 });
    diag.polygon(nutPoly, { style: new Style({ fill: "#F1E4D2", stroke: "none" }), z: -3 });
    k.hatch(screwPoly, { angle: 45, gap: 9 });
    k.hatch(nutPoly, { angle: 135, gap: 9, stroke: "#7A5A2B" });
    k.d.path("M " + screwPx.filter(([x]) => win0 - 0.01 <= x && x <= win1 + 0.01).map(([x, y]) => `${ff(x, 2)} ${ff(y, 2)}`).join(" L "), {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.2 }),
    });
    k.d.path("M " + nutPx.filter(([x]) => win0 - 0.01 <= x && x <= win1 + 0.01).map(([x, y]) => `${ff(x, 2)} ${ff(y, 2)}`).join(" L "), {
      style: new Style({ fill: "none", stroke: "#7A5A2B", strokeWidth: 2.2 }),
    });
    // Fundamental (sharp) V on the second screw tooth, dashed, with the 60 degree angle.
    const apexR = D3 / 2 + (D / 2 - D3 / 2) + H / 8;
    const cx = 1 * P;
    const [ax, ay] = [X(cx), Y(apexR)];
    k.hiddenLine([[X(cx - (apexR - D3 / 2) * T30), Y(D3 / 2)], [ax, ay], [X(cx + (apexR - D3 / 2) * T30), Y(D3 / 2)]]);
    diag.path(`M ${ff(ax - 14, 1)} ${ff(ay + 24, 1)} A 28 28 0 0 0 ${ff(ax + 14, 1)} ${ff(ay + 24, 1)}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.9 }),
    });
    diag.text("$60^\\circ$", { size: 13 }).at(ax, ay - 16, "center");
    // Reference diameters across the profile.
    const right = X(xmax) + 22;
    for (const [r, label] of [
      [D / 2, `major $d = ${ff(D, 3)}$`],
      [D2 / 2, `pitch $d_2 = ${ff(D2, 3)}$`],
      [D3 / 2, `minor $d_3 = ${ff(D3, 3)}$`],
    ] as const) {
      k.centerline([X(0) - 20, Y(r)], [right, Y(r)]);
      diag.text(label, { size: 12 }).at(right + 8, Y(r), "left_center");
    }
    // Pitch and thread depth.
    k.dimension([X(2 * P), Y(D / 2)], [X(3 * P), Y(D / 2)], `$P = ${g(P)}$`, { offset: -64, side: 1 });
    k.dimension([X(0) - 30, Y(D3 / 2)], [X(0) - 30, Y(D / 2)], "", { offset: 34, side: -1 });
    diag.text(`$h_3 = ${ff((D - D3) / 2, 3)}$`, { size: 11 }).at(X(0) - 90, Y(4.55), "right_center");
    diag.text("nut (internal thread)", { size: 12, color: "#7A5A2B" }).at(X(xmax) + 30, Y(5.5), "left_center");
    diag.text("bolt (external thread)", { size: 12 }).at(X(xmax) + 30, Y(3.8), "left_center");
    diag
      .text(
        `M10 $\\times$ 1.5: $H = 0.866P = ${ff(H, 3)}$ mm; bolt crest flat $P/8 = ${ff(P / 8, 3)}$, nut crest flat $P/4 = ${ff(P / 4, 3)}$ (mm); nut minor $D_1 = ${ff(D1, 3)}$`,
        { size: 12 },
      )
      .at(X(0) - 60, 470, "left_center");
    diag.caption(
      "**Figure 5:** Axial section of an ISO metric M10 $\\times$ 1.5 thread showing the 60 degree flank angle, pitch and the major, pitch and minor diameters",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
