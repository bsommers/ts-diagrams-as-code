/**
 * A distillation column with overhead condenser, reflux drum and reboiler.
 *
 * Benzene-toluene separation at 1.013 bar. Basis: feed F = 100 kmol/h of 50 mol %
 * benzene as saturated liquid, distillate xD = 0.95 and bottoms xB = 0.05, so the
 * overall balance gives D = B = 50 kmol/h. At a reflux ratio R = 2 the liquid
 * reflux is L = R D = 100 kmol/h and the overhead vapour V = L + D = 150 kmol/h
 * (the feed is saturated liquid, so the stripping-section vapour is also 150).
 * Condenser and reboiler duties are V times the molar latent heat of benzene
 * (30.7 kJ/mol) and of toluene (33.2 kJ/mol).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pyRound } from "../../src/py/format.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

// --- ISO 10628-style schematic symbols (drawn from primitives; no icon catalog) ---
const INK = "#1A1A1A";
const BLUE = "#2F5F9E";
const EQUIP = new Style({ fill: "#EEF2F6", stroke: INK, strokeWidth: 1.6 });
const WHITE = new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.4 });
const PIPE = { width: 1.8, color: INK };
const SIGNAL = { width: 1.2, color: BLUE, style: "dashed" };

type Pt = [number, number];

/** Python `format(x, "g")`: six significant digits, trailing zeros dropped. */
function fmtG(x: number): string {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const exp = Number(x.toExponential(5).split("e")[1]);
  if (exp < -4 || exp >= 6) {
    const [m, e] = x.toExponential(5).split("e") as [string, string];
    const mant = m.includes(".") ? m.replace(/0+$/, "").replace(/\.$/, "") : m;
    const en = Number(e);
    return `${mant}e${en < 0 ? "-" : "+"}${String(Math.abs(en)).padStart(2, "0")}`;
  }
  const s = x.toFixed(Math.max(0, 5 - exp));
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

function _arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n + 1; i++) {
    out.push([cx + rx * pyCos(a0 + ((a1 - a0) * i) / n), cy + ry * pySin(a0 + ((a1 - a0) * i) / n)]);
  }
  return out;
}

/** Vertical vessel with elliptical heads. */
function vessel(d: Diagram, cx: number, top: number, bot: number, w: number, cap: number | null = null, style: Style = EQUIP): void {
  const r = w / 2;
  const c = cap || w * 0.3;
  const pts = [..._arc(cx, top + c, r, c, 0, -Math.PI), ..._arc(cx, bot - c, r, c, Math.PI, 0)];
  d.polygon(pts, { style, z: 1 });
}

function circle(d: Diagram, cx: number, cy: number, r: number, style: Style = WHITE, z = 1): void {
  d.polygon(_arc(cx, cy, r, r, 0, 2 * Math.PI, 32), { style, z });
}

function valve(d: Diagram, x: number, y: number, s = 11.0): void {
  d.polygon([[x - s, y - 0.62 * s], [x + s, y + 0.62 * s], [x + s, y - 0.62 * s], [x - s, y + 0.62 * s]], { style: WHITE, z: 2 });
}

/** Valve body with a diaphragm actuator on a stem above it. */
function controlValve(d: Diagram, x: number, y: number, s = 11.0): void {
  d.polyline([[x, y], [x, y - 1.5 * s]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }), z: 1 });
  d.polygon(_arc(x, y - 1.5 * s, 0.9 * s, 0.8 * s, Math.PI, 2 * Math.PI, 12), { style: WHITE, z: 2 });
  valve(d, x, y, s);
}

function pump(d: Diagram, cx: number, cy: number, r = 17.0, direction = "right"): void {
  circle(d, cx, cy, r);
  const tri: Pt[] = [[-0.45 * r, -0.62 * r], [0.7 * r, 0.0], [-0.45 * r, 0.62 * r]];
  const k = ({ right: 0, down: 1, left: 2, up: 3 } as Record<string, number>)[direction]!;
  const [c, s_] = [pyRound(pyCos((k * Math.PI) / 2)), pyRound(pySin((k * Math.PI) / 2))];
  d.polygon(
    tri.map(([x, y]): Pt => [cx + x * c - y * s_, cy + x * s_ + y * c]),
    { style: new Style({ fill: INK, stroke: INK, strokeWidth: 1.0 }), z: 3 },
  );
}

/**
 * Shell-and-tube exchanger: circle with the tube bundle as a zigzag.
 *
 * The tube-side ports are the ends of the zigzag (left/right, or top/bottom
 * when `vertical`); the shell-side ports are on the other axis.
 */
function exchanger(d: Diagram, cx: number, cy: number, r = 22.0, vertical = false): void {
  circle(d, cx, cy, r, EQUIP);
  let pts: Pt[] = [[-r, 0.0]];
  [-0.62, -0.38, -0.14, 0.1, 0.34, 0.58].forEach((f, k) => {
    pts.push([f * r, (k % 2 === 0 ? -0.5 : 0.5) * r]);
  });
  pts.push([r, 0.0]);
  if (vertical) pts = pts.map(([x, y]): Pt => [y, x]);
  d.polyline(pts.map(([x, y]): Pt => [cx + x, cy + y]), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }), z: 3 });
}

/** Horizontal drum with elliptical heads. */
function hvessel(d: Diagram, cx: number, cy: number, length: number, dia: number, style: Style = EQUIP): void {
  const cap = dia * 0.4;
  const [x0, x1] = [cx - length / 2 + cap, cx + length / 2 - cap];
  const pts = [
    ..._arc(x1, cy, cap, dia / 2, -Math.PI / 2, Math.PI / 2),
    ..._arc(x0, cy, cap, dia / 2, Math.PI / 2, (3 * Math.PI) / 2),
  ];
  d.polygon(pts, { style, z: 1 });
}

/** ISA 5.1 instrument bubble; a bar through it means a control-room display. */
function bubble(d: Diagram, x: number, y: number, code: string, number: string, r = 16.0, panel = false): void {
  circle(d, x, y, r, new Style({ fill: "#FFFFFF", stroke: BLUE, strokeWidth: 1.3 }));
  if (panel) d.polyline([[x - r, y], [x + r, y]], { style: new Style({ fill: "none", stroke: BLUE, strokeWidth: 1.0 }), z: 3 });
  d.text(code, { size: 10, color: "#1F3F6E", z: 6 }).at(x, y - 1.5, "bottom_center");
  d.text(number, { size: 10, color: "#1F3F6E", z: 6 }).at(x, y + 1.5, "top_center");
}

function stream(d: Diagram, pts: Pt[], head = true, kw: { width?: number; color?: string; style?: string } = {}): unknown {
  const opts = { ...PIPE, ...kw };
  const via = pts.slice(1, -1);
  if (via.length) return d.connect(pts[0], pts[pts.length - 1], { via, arrowHead: head, ...opts });
  return d.connect(pts[0], pts[pts.length - 1], { routing: "direct", arrowHead: head, ...opts });
}

/** Stream-number marker: a small diamond. */
function snum(d: Diagram, x: number, y: number, n: number | string): void {
  d.polygon([[x, y - 11], [x + 11, y], [x, y + 11], [x - 11, y]], { style: WHITE, z: 3 });
  d.text(String(n), { size: 10, z: 6 }).at(x, y, "center");
}

function tag(d: Diagram, x: number, y: number, name: string, desc = "", anchor = "top_center", size = 12): void {
  d.text(`**${name}**` + (desc ? `\n${desc}` : ""), { size, lineHeight: 1.3 }).at(x, y, anchor);
}

function note(d: Diagram, x: number, y: number, text: string, opts: { size?: number; anchor?: string; lineHeight?: number; italic?: boolean; color?: string } = {}): void {
  const { size = 11, anchor = "left_center", ...kw } = opts;
  d.text(text, { size, ...kw }).at(x, y, anchor);
}

const [F, XF, XD, XB, R] = [100.0, 0.5, 0.95, 0.05, 2.0];
const D = (F * (XF - XB)) / (XD - XB);
const B = F - D;
const L = R * D;
const V = L + D;
const QC = ((V / 3600.0) * 30.7e3) / 1000.0; // kmol/h -> mol/s x kJ/mol -> MW
const QR = ((V / 3600.0) * 33.2e3) / 1000.0;
const pct = (x: number): string => pyFormatFixed(x * 100, 0) + "%";

export function diagram(): Diagram {
  const [cx, top, bot, w] = [330.0, 140.0, 540.0, 90.0];
  const [lw, rw] = [cx - w / 2, cx + w / 2];
  return Diagram.run("Distillation Column with Condenser, Reboiler and Reflux", { theme: "paper" }, (d) => {
    vessel(d, cx, top, bot, w);
    const thin = new Style({ fill: "none", stroke: INK, strokeWidth: 1.1 });
    for (let k = 0; k < 12; k++) {
      const y = 190 + 26 * k;
      if (k % 2 === 0) d.polyline([[lw + 2, y], [rw - 16, y]], { style: thin, z: 2 });
      else d.polyline([[lw + 16, y], [rw - 2, y]], { style: thin, z: 2 });
    }
    tag(d, lw - 12, 200, "C-101", "Distillation column\n20 trays (schematic)", "top_right");
    // Feed.
    stream(d, [[100, 330], [lw + 2, 330]]);
    note(d, 100, 318, "Feed F, saturated liquid", { anchor: "bottom_left" });
    note(d, 100, 346, `${fmtG(F)} kmol/h, ${pct(XF)} benzene`, { anchor: "top_left" });
    // Overhead: vapour to condenser E-101, condensate to reflux drum V-101.
    stream(d, [[cx, top], [cx, 100], [498, 100]], false);
    exchanger(d, 520, 100);
    stream(d, [[520, 52], [520, 78]]);
    stream(d, [[520, 122], [520, 160]]);
    note(d, 520, 46, "cooling water in, 30 °C", { anchor: "bottom_center" });
    note(d, 532, 160, "out, 40 °C", { anchor: "top_left" });
    tag(d, 498, 88, "E-101", "Overhead condenser", "bottom_right");
    note(d, 400, 112, "81 °C vapour", { anchor: "top_left" });
    stream(d, [[542, 100], [600, 100], [600, 187]]);
    hvessel(d, 600, 215, 130, 56);
    tag(d, 640, 252, "V-101", "Reflux drum");
    // Reflux pump P-101 and the reflux / distillate split.
    stream(d, [[555, 243], [555, 300], [522, 300]]);
    pump(d, 505, 300, 17.0, "left");
    tag(d, 505, 324, "P-101", "Reflux pump");
    stream(d, [[488, 300], [430, 300]], false);
    stream(d, [[430, 300], [430, 172], [rw + 2, 172]]);
    stream(d, [[430, 300], [430, 400], [780, 400]]);
    d.point(430, 300, { dot: true, radius: 3.5 });
    note(d, 442, 240, `Reflux L =\n${fmtG(L)} kmol/h`, { anchor: "left_center" });
    note(d, 786, 400, "Distillate D", { anchor: "left_center", size: 12 });
    note(d, 786, 418, `${fmtG(D)} kmol/h, ${pct(XD)} benzene`, { anchor: "left_center" });
    // Bottoms: reboiler E-102 (thermosyphon) and product draw.
    stream(d, [[cx, bot], [cx, 600]], false);
    stream(d, [[cx, 600], [620, 600], [620, 567]]);
    exchanger(d, 620, 545, 22.0, true);
    stream(d, [[620, 523], [620, 500], [rw - 3, 500]]);
    stream(d, [[720, 545], [642, 545]]);
    note(d, 726, 545, "LP steam", { anchor: "left_center" });
    stream(d, [[598, 545], [560, 545]]);
    note(d, 552, 545, "condensate", { anchor: "right_center" });
    tag(d, 645, 478, "E-102", "Reboiler", "bottom_left");
    stream(d, [[cx, 600], [cx, 650], [200, 650]]);
    d.point(cx, 600, { dot: true, radius: 3.5 });
    note(d, 194, 650, "Bottoms B", { anchor: "right_center", size: 12 });
    note(d, 194, 668, `${fmtG(B)} kmol/h, ${pct(XB)} benzene`, { anchor: "right_center" });
    note(d, 342, 625, "109 °C", { anchor: "left_center" });
    // Design basis.
    note(
      d, 800, 120,
      "**Design basis, benzene / toluene**\n" +
        `F = ${fmtG(F)} kmol/h, z = ${pyFormatFixed(XF, 2)}, saturated liquid\n` +
        `D = ${fmtG(D)} kmol/h, xD = ${pyFormatFixed(XD, 2)}\n` +
        `B = ${fmtG(B)} kmol/h, xB = ${pyFormatFixed(XB, 2)}\n` +
        `R = L/D = ${fmtG(R)}, L = ${fmtG(L)}, V = ${fmtG(V)} kmol/h\n` +
        `Qc = ${pyFormatFixed(QC, 2)} MW, Qr = ${pyFormatFixed(QR, 2)} MW\n` +
        "P = 1.013 bar (top), feed on tray 9 (figure 9)",
      { anchor: "top_left", lineHeight: 1.5 },
    );
    d.caption("**Figure 2:** Distillation column with overhead condenser, reflux drum, reflux pump and thermosyphon reboiler", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
