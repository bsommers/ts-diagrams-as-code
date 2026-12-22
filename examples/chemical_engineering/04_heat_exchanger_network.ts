/**
 * A shell-and-tube heat exchanger network with duties, temperatures and areas.
 *
 * A cold feed (heat-capacity flow 20 kW/K) is heated from 30 to 150 C against a hot
 * reactor effluent (25 kW/K, 180 to 40 C). Recovery exchanger E-301 passes the hot
 * effluent against the cold feed; steam heater E-302 trims the feed to 150 C; and
 * cooler E-303 brings the effluent down to 40 C against cooling water. Duties
 * follow from Q = (m cp) dT, log-mean temperature differences from the terminal
 * temperatures of each unit (counter-current), and areas from A = Q / (U LMTD).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pyRound } from "../../src/py/format.js";
import { pyCos, pyLog, pyPow, pySin } from "../../src/py/math.js";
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

const [HOT, COLD] = ["#A33A3A", "#2F5F9E"];
const [CP_H, CP_C] = [25.0, 20.0]; // heat-capacity flow rates, kW/K
const [TH_IN, TH_OUT, TC_IN, TC_OUT] = [180.0, 40.0, 30.0, 150.0];
const [T_STEAM, TW_IN, TW_OUT] = [180.0, 25.0, 35.0];

function lmtd(a: number, b: number): number {
  return Math.abs(a - b) < 1e-9 ? a : (a - b) / pyLog(a / b);
}

type Unit = [string, number, number, number, number];

/** Duty, LMTD, U and area for E-301 (recovery), E-302 (heater), E-303 (cooler). */
function network(): [number, Unit[]] {
  const q301 = CP_C * (110.0 - TC_IN); // cold feed 30 -> 110 C
  const thMid = TH_IN - q301 / CP_H; // hot effluent leaves E-301
  const q302 = CP_C * (TC_OUT - 110.0);
  const q303 = CP_H * (thMid - TH_OUT);
  const l301 = lmtd(TH_IN - 110.0, thMid - TC_IN);
  const l302 = lmtd(T_STEAM - 110.0, T_STEAM - TC_OUT);
  const l303 = lmtd(thMid - TW_OUT, TH_OUT - TW_IN);
  const rows: [string, number, number, number][] = [["E-301", q301, l301, 0.5], ["E-302", q302, l302, 0.8], ["E-303", q303, l303, 0.6]];
  return [thMid, rows.map(([n, q, lm, u]): Unit => [n, q, lm, u, q / (u * lm)])];
}

export function diagram(): Diagram {
  const [thMid, units] = network();
  const [[, q301, , , a301], [, q302, , , a302], [, q303, , , a303]] = units as [Unit, Unit, Unit];
  if (!(Math.abs(CP_H * (TH_IN - TH_OUT) - (q301 + q303)) < 1e-6)) throw new Error("assertion failed");
  if (!(Math.abs(CP_C * (TC_OUT - TC_IN) - (q301 + q302)) < 1e-6)) throw new Error("assertion failed");
  const [yc, yh] = [420.0, 220.0];
  const [x1, x2] = [330.0, 580.0];
  return Diagram.run("Shell-and-Tube Exchanger Network: Duties and Temperatures", { theme: "paper" }, (d) => {
    // Cold feed line through E-301 and E-302 (tube side).
    stream(d, [[60, yc], [x1 - 22, yc]], true, { color: COLD });
    stream(d, [[x1 + 22, yc], [x2 - 22, yc]], true, { color: COLD });
    stream(d, [[x2 + 22, yc], [800, yc]], true, { color: COLD });
    exchanger(d, x1, yc);
    exchanger(d, x2, yc);
    note(d, 60, yc - 14, `Cold feed, ${fmtG(CP_C)} kW/K`, { anchor: "bottom_left", size: 12 });
    note(d, 60, yc + 14, `${fmtG(TC_IN)} °C`, { anchor: "top_left" });
    note(d, (x1 + x2) / 2, yc - 12, "110 °C", { anchor: "bottom_center" });
    note(d, 806, yc, `${fmtG(TC_OUT)} °C to reactor`, { anchor: "left_center", size: 12 });
    // Hot effluent: shell side of E-301, then tube side of cooler E-303.
    stream(d, [[920, yh], [x1, yh], [x1, yc - 22]], true, { color: HOT });
    note(d, 920, yh - 14, `Hot reactor effluent, ${fmtG(CP_H)} kW/K`, { anchor: "bottom_right", size: 12 });
    note(d, 760, yh + 14, `${fmtG(TH_IN)} °C`, { anchor: "top_center" });
    stream(d, [[x1, yc + 22], [x1, 498]], true, { color: HOT });
    note(d, x1 + 12, 462, `${pyFormatFixed(thMid, 0)} °C`, { anchor: "left_center" });
    exchanger(d, x1, 520, 22.0, true);
    stream(d, [[x1, 542], [x1, 620]], true, { color: HOT });
    note(d, x1 + 12, 600, `${fmtG(TH_OUT)} °C to storage`, { anchor: "left_center", size: 12 });
    // Cooling water on the shell side of E-303.
    stream(d, [[170, 520], [x1 - 22, 520]], true, { color: COLD });
    stream(d, [[x1 + 22, 520], [470, 520]], true, { color: COLD });
    note(d, 170, 508, `cooling water in, ${fmtG(TW_IN)} °C`, { anchor: "bottom_left" });
    note(d, 470, 508, `out, ${fmtG(TW_OUT)} °C`, { anchor: "bottom_right" });
    // Steam and condensate on the shell side of E-302.
    stream(d, [[x2, 290], [x2, yc - 22]], true, { color: "#555555" });
    stream(d, [[x2, yc + 22], [x2, 500]], true, { color: "#555555" });
    note(d, x2 + 12, 276, `steam, 10 bar, ${fmtG(T_STEAM)} °C`, { anchor: "left_center" });
    note(d, x2 + 12, 490, "condensate", { anchor: "left_center" });
    // Equipment tags with duty and area.
    tag(d, x1 - 16, 340, "E-301", `recovery\nQ = ${pyFormatFixed(q301, 0)} kW\nA = ${pyFormatFixed(a301, 0)} m²`, "top_right");
    tag(d, x2 + 16, 318, "E-302", `steam heater\nQ = ${pyFormatFixed(q302, 0)} kW\nA = ${pyFormatFixed(a302, 0)} m²`, "top_left");
    tag(d, x1 - 16, 540, "E-303", `cooler\nQ = ${pyFormatFixed(q303, 0)} kW\nA = ${pyFormatFixed(a303, 0)} m²`, "top_right");
    // Exchanger data table.
    const cols = [640, 712, 790, 868, 930];
    const heads = ["Unit", "Q, kW", "LMTD, K", "U, kW/m²K", "A, m²"];
    const ty = 540;
    heads.forEach((h, i) => {
      d.text(`**${h}**`, { size: 11 }).at(cols[i]!, ty, "left_center");
    });
    units.forEach(([n, q, lm, u, a], r) => {
      [n, pyFormatFixed(q, 0), pyFormatFixed(lm, 1), fmtG(u), pyFormatFixed(a, 0)].forEach((v, i) => {
        d.text(v, { size: 11 }).at(cols[i]!, ty + 22 * (r + 1), "left_center");
      });
    });
    d.polyline([[cols[0]!, ty + 11], [cols[cols.length - 1]! + 50, ty + 11]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.8 }), z: 1 });
    note(
      d, 640, 640,
      `Hot: ${fmtG(CP_H)} x (${fmtG(TH_IN)} - ${fmtG(TH_OUT)}) = ${pyFormatFixed(CP_H * (TH_IN - TH_OUT), 0)} kW = ${pyFormatFixed(q301, 0)} + ${pyFormatFixed(q303, 0)}\n` +
        `Cold: ${fmtG(CP_C)} x (${fmtG(TC_OUT)} - ${fmtG(TC_IN)}) = ${pyFormatFixed(CP_C * (TC_OUT - TC_IN), 0)} kW = ${pyFormatFixed(q301, 0)} + ${pyFormatFixed(q302, 0)}`,
      { anchor: "top_left", lineHeight: 1.5 },
    );
    d.caption("**Figure 4:** Heat recovery network with steam trim heater and cooling-water cooler", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
