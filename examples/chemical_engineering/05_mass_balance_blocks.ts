/**
 * Mass-balance blocks with a stream table: n-butane isomerisation with recycle.
 *
 * Fresh n-butane (100 kmol/h) is mixed with recycle and fed to a reactor that
 * converts 25 % of the n-butane to isobutane per pass. A separator returns all
 * unreacted n-butane and delivers pure isobutane. Isomerisation conserves moles
 * and mass, so every block balances in kmol/h and in kg/h. With a recycle the
 * unknowns are solved from the overall balance: the product equals the fresh feed
 * (100 kmol/h), the reactor feed is product / X = 400 kmol/h, and the recycle is
 * reactor feed minus fresh feed = 300 kmol/h. The table and the block checks are
 * computed from these numbers.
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

const MW = 58.12; // kg/kmol, C4H10
const [FRESH, X] = [100.0, 0.25];
const BLOCK = new Style({ fill: "#E6EDF5", fontSize: 13 });
const pct = (x: number): string => pyFormatFixed(x * 100, 0) + "%";
/** Python `f"{v:,.0f}"`. */
const commaFixed0 = (v: number): string => pyFormatFixed(v, 0).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** (number, description, n-butane, isobutane) in kmol/h. */
function streams(): [number, string, number, number][] {
  const rin = FRESH / X; // reactor feed
  const rec = rin - FRESH;
  return [
    [1, "Fresh feed", FRESH, 0.0],
    [2, "Reactor feed", rin, 0.0],
    [3, "Reactor effluent", rin * (1 - X), rin * X],
    [4, "Product", 0.0, rin * X],
    [5, "Recycle", rec, 0.0],
  ];
}

export function diagram(): Diagram {
  const tot: Record<number, number> = {};
  for (const [n, , a, b] of streams()) tot[n] = a + b;
  const check = (ok: boolean): void => {
    if (!ok) throw new Error("assertion failed");
  };
  check(Math.abs(tot[1]! + tot[5]! - tot[2]!) < 1e-9); // mixer
  check(Math.abs(tot[2]! - tot[3]!) < 1e-9); // reactor conserves moles
  check(Math.abs(tot[3]! - tot[4]! - tot[5]!) < 1e-9); // separator
  const y = 190.0;
  return Diagram.run("Mass-Balance Blocks with Stream Table", { theme: "paper" }, (d) => {
    const block = (label: string, x: number) => d.shape(label, { width: 170, height: 80, style: BLOCK }).at(x, y, "center");

    const mixer = block("**Mixer** M-101", 200);
    const reactor = block(`**Reactor** R-101\nX = ${pct(X)} per pass`, 440);
    const sep = block("**Separator** V-101\nsharp split", 680);
    for (const [a, b] of [[mixer, reactor], [reactor, sep]] as const) {
      d.connect(a.anchor("right", 0.5), b.anchor("left", 0.5), { routing: "direct", ...PIPE });
    }
    stream(d, [[30, y], [115, y]]);
    stream(d, [[765, y], [900, y]]);
    // Recycle from separator bottom back to the mixer.
    const yr = y + 110;
    stream(d, [[680, y + 40], [680, yr], [200, yr], [200, y + 40]]);
    for (const [x, num, dy] of [[62, 1, -22], [320, 2, -22], [560, 3, -22], [840, 4, -22], [440, 5, 22]] as const) {
      const yy = num === 5 ? yr + dy : y + dy;
      snum(d, x, yy, num);
    }
    note(d, 30, y + 14, "n-butane feed", { anchor: "top_left" });
    note(d, 840, y + 14, "isobutane product", { anchor: "top_center" });
    note(d, 440, yr + 34, "unreacted n-butane", { anchor: "top_center" });
    // Block balances.
    const checks: [number, string][] = [
      [200, `in ${fmtG(tot[1]!)} + ${fmtG(tot[5]!)} = out ${fmtG(tot[2]!)}`],
      [440, `in ${fmtG(tot[2]!)} = out ${fmtG(tot[3]!)}`],
      [680, `in ${fmtG(tot[3]!)} = out ${fmtG(tot[4]!)} + ${fmtG(tot[5]!)}`],
    ];
    for (const [x, text] of checks) note(d, x, y - 52, text + " kmol/h", { anchor: "bottom_center", size: 11 });
    // Stream table.
    const cols = [70, 120, 290, 410, 540, 660, 790];
    const heads = ["No.", "Stream", "n-butane, kmol/h", "isobutane, kmol/h", "total, kmol/h", "mass, kg/h", "n-C4 mol %"];
    const ty = 400.0;
    heads.forEach((h, i) => {
      d.text(`**${h}**`, { size: 12 }).at(cols[i]!, ty, "left_center");
    });
    d.polyline([[cols[0]! - 6, ty + 14], [cols[cols.length - 1]! + 100, ty + 14]], { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }), z: 1 });
    streams().forEach(([n, name, a, b], r) => {
      const t = a + b;
      const vals = [String(n), name, pyFormatFixed(a, 0), pyFormatFixed(b, 0), pyFormatFixed(t, 0), commaFixed0(t * MW), pyFormatFixed((100 * a) / t, 0)];
      vals.forEach((v, i) => {
        d.text(v, { size: 12 }).at(cols[i]!, ty + 30 + 24 * r, "left_center");
      });
    });
    d.polyline([[cols[0]! - 6, ty + 30 + 24 * 5 - 12], [cols[cols.length - 1]! + 100, ty + 30 + 24 * 5 - 12]], {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.8 }), z: 1,
    });
    d.text(
      `Overall: in ${fmtG(tot[1]!)} kmol/h = out ${fmtG(tot[4]!)} kmol/h (${commaFixed0(tot[1]! * MW)} kg/h). ` +
        `Recycle ratio R/F = ${fmtG(tot[5]! / tot[1]!)}; reactor feed = F/X = ${fmtG(tot[2]!)} kmol/h. ` +
        `M = ${pyRepr(MW)} kg/kmol.`,
      { size: 12, italic: true },
    ).at(70, ty + 30 + 24 * 5 + 14, "top_left");
    d.caption("**Figure 5:** Block flow diagram of an isomerisation loop with the stream table that closes the balance", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
