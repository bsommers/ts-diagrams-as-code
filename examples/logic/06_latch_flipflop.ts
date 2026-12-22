/**
 * An SR latch built from NOR gates, and a D flip-flop, each with a timing diagram.
 *
 * The latch is two cross-coupled NOR gates. Its waveforms are simulated by the
 * script: after every input change the gate equations Q = NOR(R, Q') and
 * Q' = NOR(S, Q) are iterated until they settle, and each output
 * changes a short propagation delay after the input that caused it. The D
 * flip-flop copies $D$ to $Q$ on each rising clock edge and holds it otherwise;
 * dashed guides mark the edges that sample $D$.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import type { Pt } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [GW, GH] = [70.0, 50.0];
const BODY = new Style({ fill: "#F3F3F3", stroke: "#111111", strokeWidth: 1.6 });
const WIRE = new Style({ stroke: "#111111", strokeWidth: 1.4 });
const BUBBLE_R = 5.0;

const f = pyRepr;
const AND_BODY = `M 0 0 H ${f(GW / 2)} A ${f(GW / 2)} ${f(GH / 2)} 0 0 1 ${f(GW / 2)} ${f(GH)} H 0 Z`;
const OR_BODY = `M 0 0 Q ${f(GW * 0.45)} 0 ${f(GW)} ${f(GH / 2)} Q ${f(GW * 0.45)} ${f(GH)} 0 ${f(GH)} Q ${f(GW * 0.26)} ${f(GH / 2)} 0 0 Z`;
// kind -> (body path with origin at its top-left corner, inverted output?, curved back?)
const BODIES: Record<string, [string, boolean]> = {
  AND: [AND_BODY, false],
  NAND: [AND_BODY, true],
  OR: [OR_BODY, false],
  NOR: [OR_BODY, true],
  XOR: [OR_BODY, false],
  NOT: [`M 0 0 L ${f(GW * 0.78)} ${f(GH / 2)} L 0 ${f(GH)} Z`, true],
};
const STUB = 16.0;

/** Shift absolute path data (M L H V Q A) by (dx, dy). */
function translate(path: string, dx: number, dy: number): string {
  const out: string[] = [];
  let cmd = "";
  let n = 0;
  for (const tok of path.split(/\s+/).filter((t) => t !== "")) {
    if (/^[A-Za-z]+$/.test(tok)) {
      cmd = tok;
      n = 0;
      out.push(tok);
      continue;
    }
    let v = Number(tok);
    if (cmd === "M" || cmd === "L" || cmd === "Q") {
      v += n % 2 === 0 ? dx : dy;
    } else if (cmd === "H") {
      v += dx;
    } else if (cmd === "V") {
      v += dy;
    } else if (cmd === "A") {
      const k = n % 7;
      if (k === 5) v += dx;
      else if (k === 6) v += dy;
    }
    n += 1;
    out.push(pyFormatFixed(v, 2));
  }
  return out.join(" ");
}

/** Draw gate `kind` with top-left corner (x, y); returns (input pins, output pin). */
function gate(diag: Diagram, kind: string, x: number, y: number, stubs = true): [Pt[], Pt] {
  const [body, inverted] = BODIES[kind]!;
  diag.path(translate(body, x, y), { style: BODY });
  if (kind === "XOR") {
    const back = `M ${-9} 0 Q ${f(GW * 0.26 - 9)} ${f(GH / 2)} ${-9} ${f(GH)}`;
    diag.path(translate(back, x, y), { style: new Style({ fill: "none", stroke: "#111111", strokeWidth: 1.6 }) });
  }
  const mid = y + GH / 2;
  let ins: Pt[];
  let tip: number;
  if (kind === "NOT") {
    ins = [[x - STUB, mid]];
    tip = x + GW * 0.78;
  } else {
    ins = [[x - STUB, y + GH * 0.25], [x - STUB, y + GH * 0.75]];
    tip = x + GW;
  }
  let outX = tip;
  if (inverted) {
    diag.path(
      `M ${pyFormatFixed(tip, 2)} ${pyFormatFixed(mid, 2)} a ${f(BUBBLE_R)} ${f(BUBBLE_R)} 0 1 1 ${f(2 * BUBBLE_R)} 0 ` +
        `a ${f(BUBBLE_R)} ${f(BUBBLE_R)} 0 1 1 ${f(-2 * BUBBLE_R)} 0 Z`,
      { style: new Style({ fill: "#FFFFFF", stroke: "#111111", strokeWidth: 1.6 }) },
    );
    outX = tip + 2 * BUBBLE_R;
  }
  // Input leads reach the back of the body; OR-type backs are curved, so run them in to the curve.
  const inset = ({ OR: 7.0, NOR: 7.0, XOR: 0.0 } as Record<string, number>)[kind] ?? 0.0;
  const backX = x + inset;
  const leads: [Pt, Pt][] = [];
  if (stubs) {
    for (const [px, py] of ins) leads.push([[px, py], [backX, py]]);
    for (const [a, b] of leads) diag.polyline([a, b], { style: WIRE, obstacle: false });
    diag.polyline([[outX, mid], [outX + STUB, mid]], { style: WIRE, obstacle: false });
  }
  return [ins, [outX + STUB, mid]];
}

const PX = 38.0; // pixels per time unit
const SLOPE = 3.0;
const AMP = 22.0;
const PITCH = 44.0;
const WAVE = new Style({ stroke: "#111111", strokeWidth: 1.6 });
const GUIDE = new Style({ stroke: "#777777", strokeWidth: 0.7, dash: "3,3" });
const LATCH_DELAY = [0.12, 0.26]; // propagation delay of the first and second NOR gate

/** Iterate the two NOR equations until the latch is stable. */
function settle(s: number, r: number, q: number, qb: number): [number, number] {
  for (let i = 0; i < 8; i++) {
    const [q2, qb2] = [1 - (r | qb), 1 - (s | q)];
    if (q2 === q && qb2 === qb) break;
    [q, qb] = [q2, qb2];
  }
  return [q, qb];
}

/** Times at which a signal given as (time, new value) steps actually changes. */
function levelChanges(events: [number, number][], start = 0): number[] {
  const out: number[] = [];
  let cur = start;
  for (const [t, v] of events) {
    if (v !== cur) {
      out.push(t);
      cur = v;
    }
  }
  return out;
}

type Waves = [string, [number, number[]]][];

/** S, R as pulses; Q and Q-bar by simulation. Returns {name: (start level, change times)}. */
function latchWaveforms(): Waves {
  const sEvents: [number, number][] = [[1.0, 1], [2.0, 0], [5.0, 1], [6.0, 0]];
  const rEvents: [number, number][] = [[3.0, 1], [4.0, 0]];
  const times = [...new Set([...sEvents, ...rEvents].map(([t]) => t))].sort((a, b) => a - b);
  let s = 0;
  let r = 0;
  let [q, qb] = settle(0, 1, 0, 1); // start in the reset state
  const qEvents: [number, number][] = [];
  const qbEvents: [number, number][] = [];
  for (const t of times) {
    s = new Map(sEvents).get(t) ?? s;
    r = new Map(rEvents).get(t) ?? r;
    const [nq, nqb] = settle(s, r, q, qb);
    if (s && r) throw new Error("S = R = 1 is the forbidden input");
    if (nq !== q) qEvents.push([t + LATCH_DELAY[0]!, nq]);
    if (nqb !== qb) qbEvents.push([t + LATCH_DELAY[1]!, nqb]);
    [q, qb] = [nq, nqb];
  }
  return [
    ["S", [0, levelChanges(sEvents)]], ["R", [0, levelChanges(rEvents)]],
    ["Q", [0, levelChanges(qEvents)]], ["$Q'$", [1, levelChanges(qbEvents, 1)]],
  ];
}

function dffWaveforms(): [number[], Waves] {
  const clkRise = [1.0, 3.0, 5.0, 7.0];
  const clk = clkRise.flatMap((r) => [r, r + 1.0]);
  const dEvents: [number, number][] = [[2.3, 1], [4.4, 0], [6.2, 1]];
  const dChanges = levelChanges(dEvents);

  const dAt = (t: number): number => dChanges.filter((c) => c <= t).length % 2;

  const qEvents: number[] = [];
  let q = 0;
  for (const r of clkRise) {
    if (dAt(r - 0.01) !== q) {
      q = dAt(r - 0.01);
      qEvents.push(r + 0.15);
    }
  }
  return [clkRise, [["CLK", [0, clk]], ["D", [0, dChanges]], ["Q", [0, qEvents]]]];
}

function wavePoints(x0: number, yTop: number, start: number, changes: number[], tEnd: number): Pt[] {
  const y = (level: number): number => yTop + (level ? 0.0 : AMP);

  let level = start;
  const pts: Pt[] = [[x0, y(start)]];
  for (const t of changes) {
    const x = x0 + t * PX;
    pts.push([x - SLOPE / 2, y(level)], [x + SLOPE / 2, y(1 - level)]);
    level = 1 - level;
  }
  return [...pts, [x0 + tEnd * PX, y(level)]];
}

/** Draw a timing diagram; returns its bottom y. */
function timing(diag: Diagram, x0: number, y0: number, waves: Waves, tEnd: number, guides: number[] | null = null): number {
  const bottom = y0 + PITCH * waves.length;
  for (const t of guides ?? []) {
    diag.polyline([[x0 + t * PX, y0 - 16], [x0 + t * PX, bottom]], { style: GUIDE, obstacle: false });
  }
  waves.forEach(([name, [start, changes]], row) => {
    const top = y0 + row * PITCH;
    const label = name.startsWith("$") ? name : "$" + name + "$";
    diag.text(label, { size: 14 }).at(x0 - 14, top + AMP / 2, "right_center");
    diag.polyline(wavePoints(x0, top, start, changes, tEnd), { style: WAVE });
  });
  return bottom;
}

export function diagram(): Diagram {
  return Diagram.run("SR latch and D flip-flop", { theme: "paper" }, (diag) => {
    // ---- SR latch schematic (NOR gates) -----------------------------------------------------
    const [gx, y1, y2] = [150.0, 50.0, 150.0];
    const [in1, out1] = gate(diag, "NOR", gx, y1);
    const [in2, out2] = gate(diag, "NOR", gx, y2);
    const left = 60.0;
    const pin = in1[0]![0];
    // R into the first gate, S into the second
    diag.polyline([[left, in1[0]![1]], [pin, in1[0]![1]]], { style: WIRE, obstacle: false });
    diag.polyline([[left, in2[1]![1]], [pin, in2[1]![1]]], { style: WIRE, obstacle: false });
    diag.text("$R$", { size: 15 }).at(left - 8, in1[0]![1], "right_center");
    diag.text("$S$", { size: 15 }).at(left - 8, in2[1]![1], "right_center");
    // cross-coupling: Q to the second gate, Q-bar to the first
    const [xr, gapQ, gapQb] = [out1[0] + 24, 118.0, 132.0];
    const [xlQ, xlQb] = [pin - 30, pin - 54];
    diag.polyline([out1, [xr, out1[1]], [xr, gapQ], [xlQ, gapQ], [xlQ, in2[0]![1]], in2[0]!], { style: WIRE, obstacle: false });
    diag.polyline([out2, [xr, out2[1]], [xr, gapQb], [xlQb, gapQb], [xlQb, in1[1]![1]], in1[1]!], { style: WIRE, obstacle: false });
    diag.polyline([[xr, out1[1]], [xr + 50, out1[1]]], { style: WIRE, obstacle: false });
    diag.polyline([[xr, out2[1]], [xr + 50, out2[1]]], { style: WIRE, obstacle: false });
    diag.point(xr, out1[1], { dot: true, radius: 3 });
    diag.point(xr, out2[1], { dot: true, radius: 3 });
    diag.text("$Q$", { size: 15 }).at(xr + 58, out1[1], "left_center");
    diag.text("$Q'$", { size: 15 }).at(xr + 58, out2[1], "left_center");
    diag.text("**SR latch** (NOR)", { size: 13, align: "center" }).at(gx + 40, y2 + GH + 24, "top_center");

    // ---- D flip-flop symbol -----------------------------------------------------------------
    const [bx, by, bw, bh] = [560.0, 70.0, 100.0, 120.0];
    diag.polygon([[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]], {
      style: new Style({ fill: "#F3F3F3", stroke: "#111111", strokeWidth: 1.6 }),
    });
    const [dy, cy] = [by + 30, by + bh - 30];
    diag.polyline([[bx - 40, dy], [bx, dy]], { style: WIRE, obstacle: false });
    diag.polyline([[bx - 40, cy], [bx, cy]], { style: WIRE, obstacle: false });
    diag.polyline([[bx, cy - 9], [bx + 14, cy], [bx, cy + 9]], { style: new Style({ stroke: "#111111", strokeWidth: 1.4 }), obstacle: false });
    diag.polyline([[bx + bw, dy], [bx + bw + 40, dy]], { style: WIRE, obstacle: false });
    diag.polyline([[bx + bw, cy], [bx + bw + 40, cy]], { style: WIRE, obstacle: false });
    diag.text("$D$", { size: 15 }).at(bx - 48, dy, "right_center");
    diag.text("CLK", { size: 13 }).at(bx - 48, cy, "right_center");
    diag.text("$Q$", { size: 15 }).at(bx + bw + 48, dy, "left_center");
    diag.text("$Q'$", { size: 15 }).at(bx + bw + 48, cy, "left_center");
    diag.text("**D flip-flop**\n*(rising-edge)*", { size: 13, align: "center" }).at(bx + bw / 2, by + bh / 2, "center");

    // ---- timing diagrams --------------------------------------------------------------------
    const ty = 330.0;
    const tEnd = 8.5;
    const sx = 100.0;
    const latch = latchWaveforms();
    const bottom = timing(diag, sx, ty, latch, tEnd);
    for (const [t0, t1, name] of [[1.0, 2.0, "set"], [3.0, 4.0, "reset"], [5.0, 6.0, "set"]] as const) {
      diag.text(`*${name}*`, { size: 11, font: "serif" }).at(sx + ((t0 + t1) / 2) * PX, ty - 18, "bottom_center");
    }
    diag.text("*hold*", { size: 11, font: "serif", color: "#666666" }).at(sx + 2.5 * PX, ty - 18, "bottom_center");
    diag.text("*hold*", { size: 11, font: "serif", color: "#666666" }).at(sx + 4.5 * PX, ty - 18, "bottom_center");
    diag.text("*hold*", { size: 11, font: "serif", color: "#666666" }).at(sx + 7.0 * PX, ty - 18, "bottom_center");

    const dx = 560.0 - 30;
    const [rises, dff] = dffWaveforms();
    timing(diag, dx, ty, dff, tEnd, rises);
    rises.forEach((r, k) => {
      diag.text(`${k + 1}`, { size: 11, color: "#555555" }).at(dx + r * PX, ty - 20, "bottom_center");
    });
    diag.text("*rising clock edges sample $D$*", { size: 11, font: "serif" }).at(dx, ty - 40, "bottom_left");

    diag.text("time $\\to$", { size: 12, font: "serif" }).at(sx + tEnd * PX, bottom + 8, "top_right");
    diag.text("time $\\to$", { size: 12, font: "serif" }).at(dx + tEnd * PX, bottom + 8, "top_right");
    diag
      .text(
        "S = R = 1 is the forbidden input of the NOR latch and is not applied. " +
          "At each rising edge the flip-flop takes the value $D$ had just before it.",
        { size: 12, font: "serif", italic: true, maxWidth: 820 },
      )
      .at(60, bottom + 40);
    diag.caption(
      "**Figure 6:** An SR latch from NOR gates and a rising-edge D flip-flop, each with its timing diagram",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
