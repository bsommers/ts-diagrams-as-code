/**
 * A simple process flow diagram: feed, preheater, reactor and flash separator.
 *
 * Feed from tank T-101 is pumped to 10 bar, heated from 25 to 150 C with low-pressure
 * steam in the shell-and-tube exchanger E-101, converted in the stirred reactor R-101
 * and let down through pressure-control valve PV-101 into the flash drum V-101, which
 * splits a vapour product from a liquid product. Symbols follow ISO 10628 / ISA 5.1
 * conventions (circle with zigzag for a tube bundle, bowtie for a valve); every
 * symbol is drawn from primitives.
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

const Y = 380.0; // main process line

export function diagram(): Diagram {
  return Diagram.run("Simple Process Flow: Feed, Exchanger, Reactor, Separator", { theme: "paper" }, (d) => {
    // Feed tank T-101 and pump P-101.
    vessel(d, 110, 290, 410, 80);
    tag(d, 110, 420, "T-101", "Feed tank");
    stream(d, [[20, 330], [72, 330]]);
    note(d, 22, 345, "Feed", { anchor: "top_left", size: 12 });
    stream(d, [[150, Y], [232, Y]], false);
    pump(d, 250, Y);
    tag(d, 250, 405, "P-101", "Feed pump");
    // Preheater E-101 with LP steam on the shell side.
    stream(d, [[267, Y], [358, Y]], false);
    exchanger(d, 380, Y);
    stream(d, [[402, Y], [490, Y]]);
    stream(d, [[380, 270], [380, Y - 22]]);
    stream(d, [[380, Y + 22], [380, 470]]);
    note(d, 380, 262, "LP steam, 4 bar", { anchor: "bottom_center" });
    note(d, 380, 478, "condensate", { anchor: "top_center" });
    tag(d, 368, 300, "E-101", "Feed preheater", "top_right");
    // Reactor R-101: jacket-free stirred tank with agitator.
    vessel(d, 530, 290, 450, 100);
    d.polyline([[530, 262], [530, 380]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }), z: 2 });
    d.polyline([[512, 380], [548, 380]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.4 }), z: 2 });
    circle(d, 530, 250, 12);
    d.text("M", { size: 11 }).at(530, 250, "center");
    tag(d, 530, 462, "R-101", "Stirred reactor");
    // Reactor outlet to pressure control valve PV-101 and flash drum V-101.
    d.polyline([[560, 297], [560, 200], [690, 200]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }), z: 0 });
    d.polyline([[690, 200], [790, 200], [790, 300]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }), z: 0 });
    controlValve(d, 690, 200);
    note(d, 706, 182, "PV-101", { anchor: "left_center" });
    bubble(d, 620, 130, "PIC", "101", 16.0, true);
    d.connect([620, 200], [620, 146], { routing: "direct", arrowHead: false, ...SIGNAL });
    d.connect([636, 130], [690, 174], { via: [[690, 130]], arrowHead: true, ...SIGNAL });
    // Flash drum V-101.
    vessel(d, 790, 300, 440, 90);
    tag(d, 738, 400, "V-101", "Flash separator", "top_right");
    stream(d, [[790, 270], [790, 220]], false);
    stream(d, [[790, 440], [790, 480], [880, 480]]);
    note(d, 886, 480, "Liquid product", { size: 12 });
    stream(d, [[835, 340], [890, 340]]);
    note(d, 896, 340, "Vapour product", { size: 12 });
    // Stream numbers.
    snum(d, 50, 308, 1);
    snum(d, 190, Y - 17, 2);
    snum(d, 445, Y - 17, 3);
    snum(d, 775, 183, 4);
    snum(d, 862, 323, 5);
    snum(d, 840, 463, 6);
    note(d, 190, Y + 16, "25 \u00b0C\n1.5 bar", { anchor: "top_center", size: 11 });
    note(d, 445, Y + 16, "150 \u00b0C\n10 bar", { anchor: "top_center", size: 11 });
    note(d, 740, 218, "150 \u00b0C, 2 bar", { anchor: "top_center", size: 11 });
    // Key.
    const [kx, ky] = [60.0, 570.0];
    note(d, kx, ky - 22, "**Key**", { size: 12 });
    pump(d, kx + 20, ky + 14, 12);
    note(d, kx + 40, ky + 14, "pump");
    valve(d, kx + 140, ky + 14, 9);
    note(d, kx + 158, ky + 14, "valve");
    exchanger(d, kx + 270, ky + 14, 15);
    note(d, kx + 292, ky + 14, "exchanger (tubes as zigzag)");
    bubble(d, kx + 520, ky + 14, "PIC", "1", 14, true);
    note(d, kx + 540, ky + 14, "control-room instrument, dashed = signal");
    snum(d, kx + 840, ky + 14, "n");
    note(d, kx + 856, ky + 14, "stream number");
    d.caption("**Figure 1:** Simple process flow diagram with feed preheater, reactor and flash separator", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
