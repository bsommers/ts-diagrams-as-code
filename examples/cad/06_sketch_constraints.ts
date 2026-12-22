/** Sketch with geometric constraints (CAD domain): a slot and a rectangle with constraint glyphs and driving dimensions. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyRepr as r } from "../../src/py/format.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [L, R, ANG] = [90.0, 20.0, 15.0]; // slot: centre distance, end radius, tilt (mm, mm, deg)
const [RW, RH, RX] = [75.0, 45.0, 120.0]; // rectangle width, height, offset from origin (mm)
const S = 2.4;
const INK = "#1F2F57";
const GREEN = "#2E6B3F";
const BLUE = "#1F4FA8";
const O: Pt = [110.0, 330.0]; // sketch origin (slot centre C1), pixels

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function p(a: Pt, b: Pt, k = 1.0): Pt {
  return [a[0] + b[0] * k, a[1] + b[1] * k];
}

function glyph(diag: Diagram, text: string, at: Pt, color = GREEN, size = 11): void {
  const [x, y] = at;
  diag.polygon([[x - 10, y - 9], [x + 10, y - 9], [x + 10, y + 9], [x - 10, y + 9]], {
    style: new Style({ fill: "#FFFFFF", stroke: color, strokeWidth: 1.2 }), z: 3,
  });
  diag.text(text, { size, color, z: 4 }).at(x, y, "center");
}

function circle(diag: Diagram, c: Pt, rad: number, style: Style): void {
  diag.path(`M ${ff(c[0] - rad, 2)} ${ff(c[1], 2)} a ${r(rad)} ${r(rad)} 0 1 0 ${r(2 * rad)} 0 a ${r(rad)} ${r(rad)} 0 1 0 ${r(-2 * rad)} 0`, { style });
}

export function diagram(): Diagram {
  const th = pyRadians(ANG);
  const u: Pt = [pyCos(th), -pySin(th)]; // axis direction (screen)
  const nu: Pt = [-pySin(th), -pyCos(th)]; // normal, up-left
  const rad = R * S;
  const c1 = O;
  const c2 = p(c1, u, L * S);
  const [a1, a2] = [p(c1, nu, rad), p(c2, nu, rad)]; // upper line ends
  const [b1, b2] = [p(c1, nu, -rad), p(c2, nu, -rad)]; // lower line ends
  return Diagram.run("Sketch with geometric constraints", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { ink: INK });
    const slot =
      `M ${ff(a1[0], 2)} ${ff(a1[1], 2)} L ${ff(a2[0], 2)} ${ff(a2[1], 2)} A ${ff(rad, 2)} ${ff(rad, 2)} 0 0 1 ${ff(b2[0], 2)} ${ff(b2[1], 2)} ` +
      `L ${ff(b1[0], 2)} ${ff(b1[1], 2)} A ${ff(rad, 2)} ${ff(rad, 2)} 0 0 1 ${ff(a1[0], 2)} ${ff(a1[1], 2)} Z`;
    diag.path(slot, { style: new Style({ fill: "#E6EEF8", stroke: INK, strokeWidth: 2.2 }) });
    k.centerline(p(c1, u, -rad - 14), p(c2, u, rad + 14));
    // Origin reference line, rectangle.
    k.centerline([O[0] - 40, O[1]], [O[0] + (RX + RW) * S + 40, O[1]]);
    const rx0 = O[0] + RX * S;
    const rect: Pt[] = [[rx0, O[1]], [rx0 + RW * S, O[1]], [rx0 + RW * S, O[1] - RH * S], [rx0, O[1] - RH * S]];
    diag.polygon(rect, { style: new Style({ fill: "#E6EEF8", stroke: INK, strokeWidth: 2.2 }) });
    // Fixed origin: anchor glyph at C1.
    diag.polygon([[c1[0], c1[1]], [c1[0] - 8, c1[1] + 13], [c1[0] + 8, c1[1] + 13]], {
      style: new Style({ fill: GREEN, stroke: GREEN, strokeWidth: 1 }), z: 3,
    });
    // Coincident points (ringed) at slot junctions and rectangle corners.
    for (const q of [a1, a2, b1, b2, ...rect]) {
      circle(diag, q, 4.5, new Style({ fill: "#FFFFFF", stroke: GREEN, strokeWidth: 1.3 }));
    }
    // Constraint glyphs.
    const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    glyph(diag, "//", p(mid(a1, a2), nu, 22));
    glyph(diag, "//", p(mid(b1, b2), nu, -22));
    glyph(diag, "T", p(a2, [u[0] + nu[0], u[1] + nu[1]], 14));
    glyph(diag, "T", p(b2, [u[0] - nu[0], u[1] - nu[1]], 14));
    glyph(diag, "T", p(a1, [-u[0] + nu[0], -u[1] + nu[1]], 14));
    glyph(diag, "T", p(b1, [-u[0] - nu[0], -u[1] - nu[1]], 14));
    glyph(diag, "=", p(c2, u, rad + 26));
    glyph(diag, "=", p(c1, u, -rad - 26));
    glyph(diag, "H", [rx0 + (RW * S) / 2, O[1] + 22]);
    glyph(diag, "H", [rx0 + (RW * S) / 2, O[1] - RH * S - 22]);
    glyph(diag, "V", [rx0 + RW * S - 22, O[1] - (RH * S) / 2]);
    glyph(diag, "V", [rx0 + 22, O[1] - (RH * S) / 2]);
    glyph(diag, "$\\perp$", [rx0 + 52, O[1] - 24], GREEN, 12);
    // Driving dimensions (blue).
    const kb = new Draft(diag, { ink: BLUE });
    kb.dimension(c1, c2, `$${g(L)}$`, { offset: 112, side: -1 });
    kb.radiusDim(c2, rad, 50, { text: `$R${g(R)}$`, overshoot: 40 });
    kb.dimension([rx0, O[1]], [rx0 + RW * S, O[1]], `$${g(RW)}$`, { offset: 62, side: 1 });
    kb.dimension([rx0 + RW * S, O[1]], [rx0 + RW * S, O[1] - RH * S], "", { offset: 66, side: 1 });
    diag.text(`$${g(RH)}$`, { size: 11, color: BLUE }).at(rx0 + RW * S + 66 + 12, O[1] - (RH * S) / 2, "left_center");
    kb.dimension(O, [rx0, O[1]], `$${g(RX)}$`, { offset: 96, side: 1 });
    const arcR = 98.0;
    diag.path(`M ${ff(O[0] + arcR, 2)} ${ff(O[1], 2)} A ${r(arcR)} ${r(arcR)} 0 0 0 ${ff(O[0] + arcR * u[0], 2)} ${ff(O[1] + arcR * u[1], 2)}`, {
      style: new Style({ fill: "none", stroke: BLUE, strokeWidth: 0.9 }),
    });
    diag.text(`$${g(ANG)}^\\circ$`, { size: 12, color: BLUE }).at(O[0] + arcR + 12, O[1] - 16, "left_center");
    // Legend.
    const [lx, ly] = [730.0, 110.0];
    diag.text("Constraint key", { size: 14 }).at(lx, ly - 28, "left_center");
    const items: [string, string][] = [["//", "Parallel"], ["T", "Tangent"], ["=", "Equal"], ["H", "Horizontal"], ["V", "Vertical"], ["$\\perp$", "Perpendicular"]];
    items.forEach(([gl, name], i) => {
      glyph(diag, gl, [lx + 10, ly + i * 30]);
      diag.text(name, { size: 12 }).at(lx + 30, ly + i * 30, "left_center");
    });
    const yy = ly + items.length * 30;
    circle(diag, [lx + 10, yy], 4.5, new Style({ fill: "#FFFFFF", stroke: GREEN, strokeWidth: 1.3 }));
    diag.text("Coincident point", { size: 12 }).at(lx + 30, yy, "left_center");
    diag.polygon([[lx + 10, yy + 22], [lx + 2, yy + 36], [lx + 18, yy + 36]], { style: new Style({ fill: GREEN, stroke: GREEN }) });
    diag.text("Fixed to origin", { size: 12 }).at(lx + 30, yy + 30, "left_center");
    diag.path(`M ${r(lx)} ${r(yy + 62)} L ${r(lx + 20)} ${r(yy + 62)}`, { style: new Style({ fill: "none", stroke: BLUE, strokeWidth: 1.6 }) });
    diag.text("Driving dimension (mm)", { size: 12, color: BLUE }).at(lx + 30, yy + 62, "left_center");
    diag
      .text("Slot: origin 2 + $L$ 1 + angle 1 + $R$ 1 = 5 DOF removed,\nso it is fully constrained.", { size: 12 })
      .at(lx, yy + 105, "top_left");
    diag.caption(
      "**Figure 6:** A 2D sketch with geometric constraints (parallel, tangent, equal, horizontal, vertical, perpendicular, coincident, fixed) and driving dimensions",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
