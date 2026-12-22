/**
 * The Haber-Bosch ammonia synthesis loop with recycle and purge.
 *
 * N2 + 3 H2 -> 2 NH3 at about 450 C and 200 bar over an iron catalyst. Only part of
 * the nitrogen reacts per pass, so the gas leaving the condensing separator is
 * recycled; the argon that enters with the make-up gas cannot react or condense
 * and would build up, so a purge bleeds it off. The basis is 25 kmol/h N2 and
 * 75 kmol/h H2 of make-up with 0.6 kmol/h argon, 4 mol % argon in the loop gas and
 * 18 % per-pass N2 conversion. The purge, recycle, reactor feed and product rates
 * are solved from the atom balances, not typed in; NH3 left in the recycle gas is
 * neglected.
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

const [N2_MAKE, H2_MAKE, AR_MAKE] = [25.0, 75.0, 0.6]; // kmol/h
const [Y_AR, CONV] = [0.04, 0.18];
const pct = (x: number): string => pyFormatFixed(x * 100, 0) + "%";

function loopBalance(): [number, number, number, number] {
  const purge = AR_MAKE / Y_AR; // argon leaves only in the purge
  const n2Purge = (purge * (1 - Y_AR)) / 4.0; // loop gas is N2:H2 = 1:3 apart from argon
  const n2React = N2_MAKE - n2Purge;
  const nh3 = 2.0 * n2React;
  const n2In = n2React / CONV;
  const vapour = (n2In - n2React) / ((1 - Y_AR) / 4.0); // separator vapour
  const recycle = vapour - purge;
  const feed = N2_MAKE + H2_MAKE + AR_MAKE + recycle;
  return [purge, nh3, recycle, feed];
}

function compressor(d: Diagram, x: number, y: number, direction = "right"): void {
  const s = direction === "right" ? 1 : -1;
  d.polygon([[x - s * 15, y - 17], [x + s * 15, y - 8], [x + s * 15, y + 8], [x - s * 15, y + 17]], { style: WHITE, z: 2 });
}

export function diagram(): Diagram {
  const [purge, nh3, recycle, feed] = loopBalance();
  const [yf, ye, yr] = [250.0, 160.0, 50.0]; // forward leg, effluent leg, recycle leg
  const [rx, sx] = [560.0, 900.0];
  return Diagram.run("Haber-Bosch Ammonia Loop with Recycle and Purge", { theme: "paper" }, (d) => {
    // Make-up gas, compressor C-401, mixing point, preheater E-401.
    stream(d, [[30, yf], [92, yf]]);
    note(d, 30, yf - 30, `**Make-up gas**\n${fmtG(N2_MAKE)} N$_2$ + ${fmtG(H2_MAKE)} H$_2$ + ${fmtG(AR_MAKE)} Ar kmol/h`, { anchor: "bottom_left", size: 11 });

    compressor(d, 110, yf);
    tag(d, 110, yf + 30, "C-401", "make-up\ncompressor");
    stream(d, [[128, yf], [240, yf]], false);
    d.point(240, yf, { dot: true, radius: 3.5 });
    stream(d, [[240, yf], [318, yf]]);
    exchanger(d, 340, yf);
    tag(d, 352, yf - 26, "E-401", "feed / effluent\nexchanger", "bottom_left");
    stream(d, [[362, yf], [rx, yf], [rx, 283]]);
    note(d, 470, yf - 14, `${pyFormatFixed(feed, 0)} kmol/h to reactor`, { anchor: "bottom_left" });
    // Converter R-401 with two catalyst beds.
    vessel(d, rx, 270, 470, 100);
    for (const y of [350, 410]) {
      d.polygon([[rx - 44, y], [rx + 44, y], [rx + 44, y + 14], [rx - 44, y + 14]], { style: new Style({ fill: "#D9C7A5", stroke: INK, strokeWidth: 0.9 }), z: 2 });
    }
    note(d, rx + 62, 360, "Fe catalyst beds", { anchor: "left_center" });
    note(d, rx + 62, 380, "450 °C, 200 bar", { anchor: "left_center" });
    tag(d, rx + 62, 296, "R-401", "ammonia converter", "top_left");
    // Effluent back through E-401 (shell side), then cooler E-402.
    stream(d, [[rx, 470], [rx, 520], [340, 520], [340, yf + 22]], false);
    stream(d, [[340, yf - 22], [340, ye], [738, ye]]);
    note(d, 350, 470, "hot effluent", { anchor: "left_center" });
    exchanger(d, 760, ye);
    tag(d, 760, ye + 70, "E-402", "cooler / condenser");
    stream(d, [[760, 222], [760, ye + 22]]);
    stream(d, [[760, ye - 22], [760, 102]]);
    note(d, 770, 220, "CW in", { anchor: "left_center" });
    note(d, 770, 108, "CW out", { anchor: "left_center" });
    stream(d, [[782, ye], [830, ye], [830, 330], [sx - 43, 330]]);
    // Separator V-401: NH3 liquid out, gas to recycle and purge.
    vessel(d, sx, 280, 440, 90);
    tag(d, sx - 56, 400, "V-401", "NH$_3$ separator\n35 °C, 200 bar", "top_right");

    stream(d, [[sx, 440], [sx, 490], [1010, 490]]);
    note(d, 1016, 490, `Liquid NH$_3$\n${pyFormatFixed(nh3, 1)} kmol/h`, { anchor: "left_center", size: 12 });
    stream(d, [[sx, 280], [sx, yr], [583, yr]], false);
    d.point(sx, 130, { dot: true, radius: 3.5 });
    stream(d, [[sx, 130], [1010, 130]]);
    note(d, 1016, 130, `Purge\n${pyFormatFixed(purge, 0)} kmol/h`, { anchor: "left_center", size: 12 });
    compressor(d, 560, yr, "left");
    tag(d, 560, yr + 30, "C-402", "recycle\ncompressor");
    stream(d, [[543, yr], [240, yr], [240, yf - 4]]);
    note(d, 400, yr - 14, `Recycle ${pyFormatFixed(recycle, 0)} kmol/h`, { anchor: "bottom_center" });
    // Basis.
    note(
      d, 30, 350,
      "**Loop basis**\n" +
        `Argon ${pct(Y_AR)} in loop gas sets purge = ${fmtG(AR_MAKE)}/${fmtG(Y_AR)} = ${pyFormatFixed(purge, 0)} kmol/h\n` +
        `N$_2$ converted per pass ${pct(CONV)}; N$_2$ reacted = ${pyFormatFixed(N2_MAKE - (purge * (1 - Y_AR)) / 4, 1)} kmol/h\n` +
        `NH$_3$ = 2 x N$_2$ reacted = ${pyFormatFixed(nh3, 1)} kmol/h\n` +
        `Reactor feed ${pyFormatFixed(feed, 0)} = make-up ${fmtG(N2_MAKE + H2_MAKE + AR_MAKE)} + recycle ${pyFormatFixed(recycle, 0)}`,
      { anchor: "top_left", lineHeight: 1.5, size: 12 },
    );
    d.caption("**Figure 6:** Ammonia synthesis loop: make-up compression, converter, condensation, recycle and argon purge", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
