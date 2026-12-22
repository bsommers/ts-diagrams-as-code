/**
 * A jacketed CSTR with a temperature control loop on the coolant valve.
 *
 * Exothermic first-order reaction A -> B in a 2 m3 stirred tank. At steady state
 * the conversion is X = k tau / (1 + k tau), the heat released is
 * (-dHr) F_A0 X, and the jacket must remove that heat less what the feed needs to
 * warm up to the reactor temperature:
 * Q_jacket = (-dHr) F_A0 X - q rho cp (T - T_feed). The coolant flow follows from
 * Q_jacket and the cooling-water rise. All values below are computed from the
 * basis, so the printed duties are consistent.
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

const [VOL, Q_VOL, CA0] = [2.0, 0.1, 2.0]; // m3, m3/min feed, kmol/m3
const [K, DHR] = [0.1, 60.0]; // 1/min at reactor temperature, kJ/mol released
const [T_R, T_F] = [80.0, 70.0]; // reactor and feed temperature, C
const RHO_CP = 4.0e3; // kJ/(m3 K) for the aqueous mixture
const [T_IN, T_OUT, CP_W] = [25.0, 35.0, 4.18]; // cooling water, C and kJ/(kg K)

function basis(): [number, number, number, number, number, number] {
  const tau = VOL / Q_VOL;
  const x = (K * tau) / (1 + K * tau);
  const qRxn = (DHR * CA0 * 1000.0 * Q_VOL * x) / 60.0; // kJ/s = kW
  const qSens = ((RHO_CP * Q_VOL) / 60.0) * (T_R - T_F);
  const qJac = qRxn - qSens;
  return [tau, x, qRxn, qSens, qJac, qJac / (CP_W * (T_OUT - T_IN))];
}

export function diagram(): Diagram {
  const [tau, x, qRxn, qSens, qJac, mCw] = basis();
  const [cx, top, bot, w] = [400.0, 150.0, 400.0, 130.0];
  const cap = w * 0.3;
  return Diagram.run("CSTR with Cooling Jacket and Temperature Control Loop", { theme: "paper" }, (d) => {
    // Jacket first so the vessel draws over it.
    const rj = w / 2 + 14;
    d.polygon(
      [[cx + rj, 235], [cx + rj, bot - cap], ..._arc(cx, bot - cap, rj, cap + 10, 0, Math.PI).slice(1), [cx - rj, 235]],
      { style: new Style({ fill: "#DCEBF7", stroke: INK, strokeWidth: 1.3 }), z: 0 },
    );
    vessel(d, cx, top, bot, w);
    // Agitator: motor, shaft and flat-blade impeller.
    d.polyline([[cx, 108], [cx, 330]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }), z: 2 });
    d.polyline([[cx - 32, 330], [cx + 32, 330]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 3.0 }), z: 2 });
    circle(d, cx, 96, 13);
    d.text("M", { size: 11, z: 6 }).at(cx, 96, "center");
    tag(d, 300, 392, "R-201", "Jacketed CSTR", "top_right");
    note(d, 307, 300, "cooling\njacket", { anchor: "right_center" });
    // Feed in, product out.
    stream(d, [[130, 195], [cx - w / 2 + 2, 195]]);
    note(d, 130, 183, `Feed A, ${fmtG(T_F)} °C`, { anchor: "bottom_left" });
    note(d, 130, 210, `${fmtG(Q_VOL * 60)} m³/h, ${fmtG(CA0)} kmol/m³`, { anchor: "top_left" });
    stream(d, [[cx, bot], [cx, 470], [560, 470]]);
    note(d, 566, 470, `Product A + B, ${fmtG(T_R)} °C`, { anchor: "left_center" });
    note(d, 566, 488, `conversion X = ${pyFormatFixed(x, 2)}`, { anchor: "left_center" });
    // Coolant: in through TV-201 at the jacket bottom, out at the top.
    stream(d, [[720, 345], [cx + rj, 345]]);
    controlValve(d, 640, 345);
    note(d, 720, 360, `Cooling water in, ${fmtG(T_IN)} °C`, { anchor: "top_right" });
    tag(d, 654, 322, "TV-201", "fail open", "bottom_left");
    stream(d, [[cx - rj, 250], [200, 250]]);
    note(d, 200, 262, `CW out, ${fmtG(T_OUT)} °C`, { anchor: "top_left" });
    // Control loop: thermowell -> TT-201 -> TIC-201 -> TV-201.
    d.polyline([[430, 270], [430, 110], [454, 110]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }), z: 2 });
    bubble(d, 470, 110, "TT", "201");
    bubble(d, 640, 170, "TIC", "201", 16.0, true);
    d.connect([486, 110], [640, 154], { via: [[640, 110]], arrowHead: true, ...SIGNAL });
    d.connect([640, 186], [640, 312], { routing: "direct", arrowHead: true, ...SIGNAL });
    note(d, 662, 170, `SP = ${fmtG(T_R)} °C`, { anchor: "left_center" });
    // Basis and steady-state energy balance.
    note(
      d, 130, 530,
      "**Steady-state basis**\n" +
        `V = ${fmtG(VOL)} m³, q = ${fmtG(Q_VOL)} m³/min, $\\tau = V/q = ${fmtG(tau)}$ min, ` +
        `k = ${fmtG(K)} min$^{-1}$, $X = k\\tau/(1+k\\tau) = ${pyFormatFixed(x, 3)}$\n` +
        `Reaction heat ${pyFormatFixed(qRxn, 0)} kW, feed warm-up ${pyFormatFixed(qSens, 0)} kW, ` +
        `jacket duty $Q_j$ = ${pyFormatFixed(qJac, 0)} kW, cooling water ${pyFormatFixed(mCw, 2)} kg/s`,
      { anchor: "top_left", lineHeight: 1.5, size: 12 },
    );
    d.text("$Q_j = (-\\Delta H_r)\\,F_{A0}\\,X - q\\,\\rho c_p\\,(T - T_{\\mathrm{feed}})$", { size: 14 }).at(130, 600, "top_left");
    d.caption("**Figure 3:** Jacketed CSTR with a feedback temperature loop that throttles the cooling-water valve", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
