/**
 * Residence time distributions for an ideal CSTR, three CSTRs in series and a PFR.
 *
 * In dimensionless time theta = t / tau the exit-age density is
 * E(theta) = exp(-theta) for one CSTR, E = N (N theta)^(N-1) exp(-N theta) / (N-1)!
 * for N tanks in series (N = 3 here), and a Dirac delta at theta = 1 for plug flow.
 * The cumulative curve is F(theta) = integral of E. For a first-order reaction
 * with k tau = 2 the conversion is X = 1 - integral E(theta) exp(-k tau theta) dtheta,
 * which the script integrates numerically and checks against the closed forms
 * (CSTR: k tau/(1 + k tau); N tanks: 1 - (1 + k tau/N)^-N; PFR: 1 - exp(-k tau)).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pyRound, pySum } from "../../src/py/format.js";
import { pyCos, pyExp, pyPow, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

// --- ISO 10628-style schematic symbols (drawn from primitives; no icon catalog) ---
const INK = "#1A1A1A";
let BLUE = "#2F5F9E";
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

const KT = 2.0; // k tau for the conversion comparison
const N_SERIES = 3;
BLUE = "#1F4E8C";
const [GREEN, RED, GREY] = ["#2E6B3F", "#A33A3A", "#777777"];
void GREY;

const factorial = (n: number): number => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

function eCstr(th: number): number {
  return pyExp(-th);
}

function eSeries(th: number, n: number = N_SERIES): number {
  return (n * pyPow(n * th, n - 1) * pyExp(-n * th)) / factorial(n - 1);
}

function fCstr(th: number): number {
  return 1.0 - pyExp(-th);
}

function fSeries(th: number, n: number = N_SERIES): number {
  const terms: number[] = [];
  for (let i = 0; i < n; i++) terms.push(pyPow(n * th, i) / factorial(i));
  return 1.0 - pyExp(-n * th) * pySum(terms);
}

function conversion(e: (th: number) => number, kt: number, upper = 40.0, steps = 40000): number {
  const h = upper / steps;
  const terms: number[] = [];
  for (let i = 0; i < steps; i++) {
    terms.push(0.5 * h * (e(i * h) * pyExp(-kt * i * h) + e((i + 1) * h) * pyExp(-kt * (i + 1) * h)));
  }
  return 1.0 - pySum(terms);
}

export function diagram(): Diagram {
  const [xCstr, xSer, xPfr] = [conversion(eCstr, KT), conversion(eSeries, KT), 1.0 - pyExp(-KT)];
  const check = (ok: boolean): void => {
    if (!ok) throw new Error("assertion failed");
  };
  check(Math.abs(xCstr - KT / (1 + KT)) < 1e-4);
  check(Math.abs(xSer - (1 - pyPow(1 + KT / N_SERIES, -N_SERIES))) < 1e-4);
  const thin = new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 });
  return Diagram.run("Residence Time Distribution: CSTR vs PFR", { theme: "paper" }, (d) => {
    // Reactor symbols: one stirred tank, three in series, a plug-flow tube.
    vessel(d, 150, 50, 130, 60);
    d.polyline([[150, 36], [150, 110]], { style: thin, z: 2 });
    d.polyline([[136, 110], [164, 110]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.4 }), z: 2 });
    stream(d, [[60, 70], [121, 70]], true, { width: 1.4 });
    stream(d, [[150, 130], [150, 150], [230, 150]], true, { width: 1.4 });
    note(d, 150, 168, "**CSTR**, N = 1", { anchor: "top_center", size: 12, color: BLUE });
    for (let k = 0; k < N_SERIES; k++) {
      const x = 420 + 70 * k;
      vessel(d, x, 70, 130, 44);
      d.polyline([[x, 58], [x, 112]], { style: thin, z: 2 });
      d.polyline([[x - 9, 112], [x + 9, 112]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.2 }), z: 2 });
      if (k < N_SERIES - 1) stream(d, [[x + 22, 120], [x + 48, 120]], true, { width: 1.2 });
    }
    stream(d, [[360, 120], [398, 120]], true, { width: 1.2 });
    stream(d, [[562, 120], [600, 120]], true, { width: 1.2 });
    note(d, 490, 168, "**3 CSTRs in series**", { anchor: "top_center", size: 12, color: GREEN });
    d.polygon([[740, 90], [900, 90], [900, 130], [740, 130]], { style: EQUIP, z: 1 });
    for (const x of [775, 810, 845, 880]) {
      d.polyline([[x, 96], [x, 124]], { style: new Style({ fill: "none", stroke: "#9AA5B1", strokeWidth: 0.8 }), z: 2 });
    }
    stream(d, [[690, 110], [738, 110]], true, { width: 1.4 });
    stream(d, [[902, 110], [950, 110]], true, { width: 1.4 });
    note(d, 820, 168, "**PFR**, plug flow", { anchor: "top_center", size: 12, color: RED });

    // E(theta).
    const p = new Plot(d, { x: [0, 3], y: [0, 1.2], origin: [90.0, 560.0], size: [400.0, 300.0] });
    p.grid({ xstep: 0.5, ystep: 0.2 });
    p.axes({ xlabel: "$\\theta = t/\\tau$", ylabel: "$E(\\theta)$", xstep: 0.5, ystep: 0.2, throughZero: false });
    p.function(eCstr, 0, 3, { stroke: BLUE, width: 2.6 });
    p.function((th) => eSeries(th), 0, 3, { stroke: GREEN, width: 2.6 });
    p.line([1, 0], [1, 1.12], { stroke: RED, width: 2.6 });
    p.dot(1, 1.12, { radius: 4, fill: RED, stroke: RED });
    p.label(1, 1.12, "$\\delta(\\theta - 1)$", { dx: 8, dy: 0, anchor: "left_center", size: 13, color: RED });
    p.label(0.08, 1.0, "CSTR $e^{-\\theta}$", { dx: 6, dy: -14, anchor: "bottom_left", size: 12, color: BLUE });
    p.label(0.3, eSeries(0.3), "N = 3", { dx: -8, dy: -8, anchor: "bottom_right", size: 12, color: GREEN });
    // F(theta).
    const q = new Plot(d, { x: [0, 3], y: [0, 1.2], origin: [580.0, 560.0], size: [400.0, 300.0] });
    q.grid({ xstep: 0.5, ystep: 0.2 });
    q.axes({ xlabel: "$\\theta = t/\\tau$", ylabel: "$F(\\theta)$", xstep: 0.5, ystep: 0.2, throughZero: false });
    q.function(fCstr, 0, 3, { stroke: BLUE, width: 2.6 });
    q.function((th) => fSeries(th), 0, 3, { stroke: GREEN, width: 2.6 });
    q.polyline([[0, 0], [1, 0], [1, 1], [3, 1]], { stroke: RED, width: 2.6 });
    q.label(1, 0.5, "step at $\\theta = 1$", { dx: 8, anchor: "left_center", size: 12, color: RED });
    q.label(2.0, fCstr(2.0), "CSTR", { dx: 2, dy: 26, anchor: "top_left", size: 12, color: BLUE });
    q.label(0.62, fSeries(0.62), "N = 3", { dx: -8, dy: 6, anchor: "right_center", size: 12, color: GREEN });
    // Comparison table.
    const rows: [string, string, string][] = [
      ["", "variance $\\sigma_\\theta^2$", `conversion, $k\\tau$ = ${fmtG(KT)}`],
      ["CSTR", "1", pyFormatFixed(xCstr, 3)],
      ["3 CSTRs", pyFormatFixed(1 / N_SERIES, 2), pyFormatFixed(xSer, 3)],
      ["PFR", "0", pyFormatFixed(xPfr, 3)],
    ];
    const colors = [INK, BLUE, GREEN, RED];
    rows.forEach(([a, b, c], r) => {
      const y = 618 + 22 * r;
      d.text(a ? `**${a}**` : "", { size: 12, color: colors[r]! }).at(90, y, "left_center");
      d.text(r === 0 ? `**${b}**` : b, { size: 12 }).at(190, y, "left_center");
      d.text(r === 0 ? `**${c}**` : c, { size: 12 }).at(380, y, "left_center");
    });
    d.text(
      "Both distributions have mean residence time $\\bar t = \\tau = V/q$. For a first-order reaction " +
        "$X = 1 - \\int_0^\\infty E(\\theta)\\,e^{-k\\tau\\theta}\\,d\\theta$: back-mixing " +
        "lowers conversion and the plug-flow reactor is the upper bound.",
      { size: 12, font: "serif", italic: true },
    ).at(90, 720, "top_left");
    d.caption("**Figure 10:** Exit-age distributions E and F of ideal flow patterns and their effect on conversion", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
