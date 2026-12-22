/**
 * A deterministic finite automaton for binary numbers divisible by three.
 *
 * The state is the remainder of the bits read so far. Reading a bit b turns a
 * remainder r into (2r + b) mod 3, and the script builds the transition
 * function from exactly that rule, then draws every arc from it: arcs between
 * the same two states are merged, opposite arcs bow apart, and a state that
 * loops to itself gets a loop above it. The start arrow marks $q_0$, and the
 * double border marks the accepting state. A worked run on the input 1001 (nine)
 * is traced from the same function.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyHypot, pyPow, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const R = 30.0;
const STATES = [0, 1, 2];
const CENTRES: Record<number, Point> = { 0: [170.0, 200.0], 1: [400.0, 200.0], 2: [630.0, 200.0] };
const ACCEPT = new Set([0]);
const INK = "#111111";
const LINE = new Style({ fill: "none", stroke: INK, strokeWidth: 1.5 });
const HEAD = new Style({ fill: INK, stroke: INK, strokeWidth: 0.5 });
const TAU = 2 * Math.PI;

type Point = [number, number];

function delta(r: number, bit: number): number {
  return (2 * r + bit) % 3;
}

function onCircle(c: Point, deg: number): Point {
  const a = pyRadians(deg);
  return [c[0] + R * pyCos(a), c[1] + R * pySin(a)];
}

function arrowhead(diag: Diagram, tip: Point, frm: Point, length = 11.0, half = 4.5): void {
  const [dx, dy] = [tip[0] - frm[0], tip[1] - frm[1]];
  const n = pyHypot(dx, dy) || 1.0;
  const [ux, uy] = [dx / n, dy / n];
  const base: Point = [tip[0] - ux * length, tip[1] - uy * length];
  diag.polygon([tip, [base[0] - uy * half, base[1] + ux * half], [base[0] + uy * half, base[1] - ux * half]], {
    style: HEAD, obstacle: false,
  });
}

function comb(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

function bezier(t: number, pts: Point[]): Point {
  const n = pts.length - 1;
  const term = (i: number, v: number): number => comb(n, i) * pyPow(1 - t, n - i) * pyPow(t, i) * v;
  let sx = 0;
  let sy = 0;
  pts.forEach((p, i) => {
    sx += term(i, p[0]);
    sy += term(i, p[1]);
  });
  return [sx, sy];
}

/** A quadratic or cubic bezier from pts[0] to pts[-1], with an arrowhead that stops at the end point. */
function curve(diag: Diagram, pts: Point[]): void {
  const tip = pts[pts.length - 1]!;
  const f2 = (v: number): string => pyFormatFixed(v, 2);
  const rest = pts.slice(1).flatMap((p) => [p[0], p[1]]).map(f2);
  const d = `M ${f2(pts[0]![0])} ${f2(pts[0]![1])} ` + (pts.length === 3 ? "Q " : "C ") + rest.join(" ");
  diag.path(d, { style: LINE, obstacle: false });
  arrowhead(diag, tip, pts[pts.length - 2]!);
}

export function diagram(): Diagram {
  const arcs = new Map<string, [number, number, string[]]>();
  for (const r of STATES) {
    for (const bit of [0, 1]) {
      const key = `${r},${delta(r, bit)}`;
      if (!arcs.has(key)) arcs.set(key, [r, delta(r, bit), []]);
      arcs.get(key)![2].push(String(bit));
    }
  }

  return Diagram.run("DFA for multiples of three", { theme: "paper" }, (diag) => {
    diag
      .text(String.raw`$L = \{\, w \in \{0,1\}^{*} \mid \mathrm{val}(w) \equiv 0 \ (\mathrm{mod}\ 3) \,\}$`, { size: 16 })
      .at(400, 50, "center");

    for (const s of STATES) {
      diag
        .shape("$q_" + s + "$", {
          width: 2 * R, height: 2 * R,
          style: new Style({ radius: R, fontSize: 16, fill: "#FFFFFF", strokeWidth: 1.6, double: ACCEPT.has(s) ? 4 : 0 }),
        })
        .at(CENTRES[s]![0], CENTRES[s]![1], "center");
    }

    // start arrow into q0
    const q0 = CENTRES[0]!;
    diag.polyline([[q0[0] - R - 70, q0[1]], [q0[0] - R - 10, q0[1]]], { style: LINE, obstacle: false });
    arrowhead(diag, [q0[0] - R, q0[1]], [q0[0] - R - 20, q0[1]]);
    diag.text("start", { size: 12, font: "serif", italic: true }).at(q0[0] - R - 40, q0[1] - 10, "bottom_center");

    const sortedArcs = [...arcs.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    for (const [a, b, bits] of sortedArcs) {
      const label = bits.join(", ");
      const [ca, cb] = [CENTRES[a]!, CENTRES[b]!];
      if (a === b) {
        const [s, e] = [onCircle(ca, -125), onCircle(ca, -55)];
        curve(diag, [s, [s[0] - 22, s[1] - 58], [e[0] + 22, e[1] - 58], e]);
        diag.text(label, { size: 14 }).at(ca[0], ca[1] - R - 52, "bottom_center");
      } else {
        const up = a < b; // left-to-right arcs bow upward, right-to-left arcs bow downward
        const sign = up ? -1 : 1;
        const [s, e] = up ? [onCircle(ca, -40), onCircle(cb, -140)] : [onCircle(ca, 140), onCircle(cb, 40)];
        const ctrl: Point = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2 + sign * 62];
        curve(diag, [s, ctrl, e]);
        const mid = bezier(0.5, [s, ctrl, e]);
        diag.text(label, { size: 14 }).at(mid[0], mid[1] + sign * 6, up ? "bottom_center" : "top_center");
      }
    }

    // transition table
    const [tx, ty, cw, ch] = [70.0, 330.0, 56.0, 30.0];
    [String.raw`$\delta$`, "0", "1"].forEach((h, j) => {
      diag.polygon(rect(tx + j * cw, ty, cw, ch), h, { style: new Style({ fill: "#D9DCE3", strokeWidth: 1.2, fontSize: 14 }) });
    });
    STATES.forEach((s, i) => {
      const row = ["$q_" + s + "$", "$q_" + delta(s, 0) + "$", "$q_" + delta(s, 1) + "$"];
      row.forEach((text, j) => {
        diag.polygon(rect(tx + j * cw, ty + (i + 1) * ch, cw, ch), text, {
          style: new Style({ fill: j === 0 ? "#D9DCE3" : "#FFFFFF", strokeWidth: 1.0, fontSize: 14 }),
        });
      });
    });
    diag
      .text(String.raw`$\delta(r, b) = (2r + b)\ \mathrm{mod}\ 3$`, { size: 13, align: "center" })
      .at(tx + 1.5 * cw, ty + 4 * ch + 12, "top_center");

    // trace of one run
    const word = "1001";
    const value = Number.parseInt(word, 2);
    let state = 0;
    const run = [0];
    for (const bit of word) {
      state = delta(state, Number(bit));
      run.push(state);
    }
    const [px, py, step] = [400.0, 360.0, 64.0];
    diag.text(`**Run on** ${word} (= ${value})`, { size: 13 }).at(px, ty - 6, "bottom_left");
    run.forEach((s, k) => {
      const x = px + 20 + k * step;
      diag.polygon(circleBox(x, py, 18), "$q_" + s + "$", {
        style: new Style({ fill: k === run.length - 1 && ACCEPT.has(s) ? "#BFD3EC" : "#FFFFFF", strokeWidth: 1.3, fontSize: 13 }),
        obstacle: false,
      });
      if (k) {
        const x0 = px + 20 + (k - 1) * step + 18;
        diag.polyline([[x0, py], [x - 18 - 8, py]], { style: new Style({ stroke: INK, strokeWidth: 1.2 }), obstacle: false });
        arrowhead(diag, [x - 18, py], [x - 30, py], 9, 3.5);
        diag.text(word[k - 1]!, { size: 13 }).at((x0 + x - 18) / 2, py - 6, "bottom_center");
      }
    });
    const verdict = ACCEPT.has(run[run.length - 1]!) ? "accepted" : "rejected";
    diag.text(`ends in $q_${run[run.length - 1]}$: ${verdict}`, { size: 12, font: "serif", italic: true }).at(px, py + 34, "top_left");
    diag.caption(
      "**Figure 10:** A DFA over $\\{0,1\\}$ that accepts binary numbers divisible by 3; $q_0$, double-bordered, is accepting",
      { smallCaps: true },
    );
  });
}

function rect(x: number, y: number, w: number, h: number): Point[] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function circleBox(cx: number, cy: number, r: number): Point[] {
  const out: Point[] = [];
  for (let k = 0; k < 48; k++) out.push([cx + r * pyCos((TAU * k) / 48), cy + r * pySin((TAU * k) / 48)]);
  return out;
}

runIfMain(import.meta.url, diagram);
