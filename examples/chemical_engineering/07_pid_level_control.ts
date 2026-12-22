/**
 * A level-control loop on a surge tank: instrumented schematic and block diagram.
 *
 * The tank is an integrator, A dh/dt = q_in - q_out, so a PI controller on the
 * outlet valve gives a second-order closed loop with natural frequency
 * w_n = sqrt(Kp Kc / Ti) and damping zeta = (1/2) sqrt(Kp Kc Ti), where Kp is the
 * open-loop gain from valve opening (%) to level (% of range) per second. Kp is
 * computed from the tank diameter, level range and valve capacity below, and the
 * tuning (Kc, Ti) is chosen to give zeta of about 0.7. Instrument tags follow
 * ISA 5.1: a bubble with no bar is field-mounted, a bar means a control-room
 * display.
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

const [DIAM, RANGE_M, Q_MAX] = [2.0, 3.0, 20.0]; // tank diameter m, level range m, valve capacity m3/h
const [KC, TI] = [10.0, 330.0]; // controller gain (%/%) and integral time (s)
const BLOCK = new Style({ fill: "#E6EDF5", fontSize: 13 });

function tuning(): [number, number, number, number] {
  const area = (Math.PI * pyPow(DIAM, 2)) / 4.0;
  const kp = (((Q_MAX / 3600.0 / 100.0) / area) / RANGE_M) * 100.0; // (% level / s) per % valve
  const wn = Math.sqrt((kp * KC) / TI);
  const zeta = 0.5 * Math.sqrt(kp * KC * TI);
  return [area, kp, wn, zeta];
}

export function diagram(): Diagram {
  const [area, kp, wn, zeta] = tuning();
  const [cx, top, bot, w] = [200.0, 130.0, 330.0, 120.0];
  const cap = w * 0.3;
  const levelY = 232.0; // 50 % of the straight section
  return Diagram.run("PID Level-Control Loop on a Surge Tank", { theme: "paper" }, (d) => {
    // Tank with liquid and a level line.
    const r = w / 2;
    d.polygon([[cx + r, levelY], [cx + r, bot - cap], ..._arc(cx, bot - cap, r, cap, 0, Math.PI).slice(1), [cx - r, levelY]], {
      style: new Style({ fill: "#BBD6EE", stroke: "none", strokeWidth: 0 }), z: 0,
    });
    vessel(d, cx, top, bot, w, null, new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }));
    d.polyline([[cx - r, levelY], [cx + r, levelY]], { style: new Style({ fill: "none", stroke: "#4A7BAA", strokeWidth: 1.0, dash: "4,3" }), z: 2 });
    tag(d, 100, 345, "T-101", "surge tank", "top_right");
    stream(d, [[30, 175], [cx - r + 4, 175]]);
    note(d, 30, 163, "Inflow $q_{in}$\n(disturbance)", { anchor: "bottom_left", size: 12 });
    stream(d, [[cx, bot], [cx, 410], [680, 410]]);
    note(d, 686, 410, "to downstream unit", { anchor: "left_center" });
    controlValve(d, 520, 410);
    tag(d, 548, 386, "LV-101", "fail open", "bottom_left");
    // Differential-pressure level transmitter.
    const thin = new Style({ fill: "none", stroke: INK, strokeWidth: 1.1 });
    d.polyline([[cx + r, 180], [360, 180], [360, 216]], { style: thin, z: 1 });
    d.polyline([[cx + r, 292], [360, 292], [360, 248]], { style: thin, z: 1 });
    bubble(d, 360, 232, "LT", "101");
    bubble(d, 520, 232, "LIC", "101", 16.0, true);
    d.connect([376, 232], [504, 232], { routing: "direct", arrowHead: true, ...SIGNAL });
    d.connect([520, 248], [520, 372], { routing: "direct", arrowHead: true, ...SIGNAL });
    d.connect([520, 150], [520, 216], { routing: "direct", arrowHead: true, ...SIGNAL });
    note(d, 520, 140, "SP = 50 % (1.5 m)", { anchor: "bottom_center" });
    note(d, 534, 300, `PI: Kc = ${fmtG(KC)} %/%, Ti = ${fmtG(TI)} s`, { anchor: "left_center" });
    note(d, 590, 232, "PV = level, 0 to 3 m", { anchor: "left_center" });
    // Block diagram of the same loop.
    const yb = 540.0;
    const circ = (x: number): void => {
      circle(d, x, yb, 15);
      d.polyline([[x - 8, yb - 8], [x + 8, yb + 8]], { style: thin, z: 3 });
      d.polyline([[x - 8, yb + 8], [x + 8, yb - 8]], { style: thin, z: 3 });
    };
    circ(130);
    circ(570);
    d.shape("**LIC-101**\nPI controller\n$K_c\\,(1 + 1/(T_i s))$", { width: 170, height: 76, style: BLOCK }).at(270, yb, "center");
    d.shape("**LV-101**\nvalve, % to m\u00b3/h", { width: 130, height: 76, style: BLOCK }).at(440, yb, "center");
    d.shape("**T-101**\nintegrator $1/(A s)$", { width: 140, height: 76, style: BLOCK }).at(700, yb, "center");
    stream(d, [[40, yb], [115, yb]], true, { width: 1.4 });
    note(d, 40, yb - 12, "SP", { anchor: "bottom_left" });
    stream(d, [[145, yb], [185, yb]], true, { width: 1.4 });
    note(d, 165, yb - 12, "e", { anchor: "bottom_center" });
    stream(d, [[355, yb], [375, yb]], true, { width: 1.4 });
    stream(d, [[505, yb], [555, yb]], true, { width: 1.4 });
    note(d, 530, yb - 12, "$q_{out}$", { anchor: "bottom_center" });
    stream(d, [[585, yb], [630, yb]], true, { width: 1.4 });
    stream(d, [[770, yb], [880, yb]], true, { width: 1.4 });
    note(d, 880, yb - 12, "$h$", { anchor: "bottom_right" });
    d.point(820, yb, { dot: true, radius: 3.5 });
    stream(d, [[570, 470], [570, yb - 15]], true, { width: 1.4 });
    note(d, 582, 485, "$q_{in}$", { anchor: "left_center" });
    note(d, 556, 520, "$-$", { anchor: "bottom_right", size: 12 });
    note(d, 580, 514, "$+$", { anchor: "bottom_left", size: 12 });
    d.connect([820, yb], [130, yb + 15], { via: [[820, 620], [130, 620]], arrowHead: true, width: 1.4, color: INK });
    note(d, 475, 632, "LT-101, measured level", { anchor: "top_center", size: 12 });
    note(d, 118, 520, "$+$", { anchor: "bottom_right", size: 12 });
    note(d, 118, 566, "$-$", { anchor: "top_right", size: 12 });
    d.text(
      `Tank area $A = \\pi D^2/4 = ${pyFormatFixed(area, 2)}\\,\\mathrm{m}^2$; valve gain ${fmtG(Q_MAX)} m³/h per 100 %; ` +
        `$K_p = ${pyFormatFixed(kp * 1e4, 2)}\\times 10^{-4}$ (%/s)/%.   Closed loop: $\\omega_n = \\sqrt{K_p K_c/T_i} = ${pyFormatFixed(wn, 4)}$ rad/s, ` +
        `$\\zeta = \\tfrac{1}{2}\\sqrt{K_p K_c T_i} = ${pyFormatFixed(zeta, 2)}$`,
      { size: 12 },
    ).at(40, 680, "top_left");
    d.caption("**Figure 7:** Surge-tank level loop as a P&ID fragment and as a control block diagram", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
