/**
 * A full adder built from gates, with every signal traced for one input case.
 *
 * Two half adders and an OR gate add three bits: $A$, $B$ and the carry-in
 * $C_{in}$. The script evaluates each gate for the chosen input case
 * ($A = B = C_{in} = 1$) and draws each wire by its value: a heavy blue line
 * carries a 1, a thin grey one a 0. The sum and carry-out it computes are checked
 * against ordinary addition.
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

const HIGH = "#1F4E9C";
const LOW = "#7A7A7A";
const INPUT = { A: 1, B: 1, Cin: 1 };

interface Trace {
  A: number; B: number; Cin: number; P: number; G1: number; G2: number; S: number; Cout: number;
}

/** Value on every wire of the full adder. */
function trace(a: number, b: number, cin: number): Trace {
  const p = a ^ b;
  const g1 = a & b;
  const g2 = p & cin;
  const s = p ^ cin;
  const cout = g1 | g2;
  if (2 * cout + s !== a + b + cin) throw new Error("assertion failed"); // agrees with ordinary addition
  return { A: a, B: b, Cin: cin, P: p, G1: g1, G2: g2, S: s, Cout: cout };
}

function wire(diag: Diagram, points: Pt[], value: number): void {
  const style = value ? new Style({ stroke: HIGH, strokeWidth: 2.4 }) : new Style({ stroke: LOW, strokeWidth: 1.3, dash: "5,3" });
  diag.polyline(points, { style, obstacle: false });
}

function tag(diag: Diagram, text: string, value: number, x: number, y: number, anchor = "bottom_center"): void {
  const colour = value ? HIGH : LOW;
  diag.text(`$${text} = ${value}$`, { size: 12, color: colour, align: "center" }).at(x, y, anchor);
}

function rect(x: number, y: number, w: number, h: number): [number, number][] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

export function diagram(): Diagram {
  const v = trace(INPUT.A, INPUT.B, INPUT.Cin);
  return Diagram.run("Full adder", { theme: "paper" }, (diag) => {
    // Gates (pins are 16 px in front of the body, outputs 16 px behind it).
    const [x1, x2, xo] = [210.0, 450.0, 670.0];
    const [yX1, yA1] = [60.0, 170.0];
    const [yX2, yA2] = [72.5, 260.0];
    const yOr = 182.5;
    const [xin1, xout1] = gate(diag, "XOR", x1, yX1, false);
    const [ain1, aout1] = gate(diag, "AND", x1, yA1, false);
    const [xin2, xout2] = gate(diag, "XOR", x2, yX2, false);
    const [ain2, aout2] = gate(diag, "AND", x2, yA2, false);
    const [oin, oout] = gate(diag, "OR", xo, yOr, false);

    const lead = (pin: Pt, kind: string, x: number): Pt[] => {
      const inset = kind === "OR" ? 7.0 : 0.0;
      return [pin, [x + inset, pin[1]]];
    };

    // Gate leads carry the value of the wire that arrives there.
    const wires: [Pt[], number][] = [];
    const [a, b, c] = [v.A, v.B, v.Cin];
    const left = 70.0;
    const [busA, busB, busC] = [135.0, 160.0, 395.0];
    const [pa, pb] = [xin1[0]![1], xin1[1]![1]];
    // A and B
    wires.push([[[left, pa], [xin1[0]![0], pa]], a], [[[busA, pa], [busA, ain1[0]![1]], ain1[0]!], a]);
    wires.push([[[left, pb], [xin1[1]![0], pb]], b], [[[busB, pb], [busB, ain1[1]![1]], ain1[1]!], b]);
    // P = A xor B to the second half adder
    wires.push([[xout1, xin2[0]!], v.P], [[[350, xout1[1]], [350, ain2[0]![1]], ain2[0]!], v.P]);
    // carry-in
    const cy = 345.0;
    wires.push([[[left, cy], [busC, cy], [busC, xin2[1]![1]], xin2[1]!], c], [[[busC, ain2[1]![1]], ain2[1]!], c]);
    // G1 and G2 into the OR
    wires.push([[aout1, [oin[0]![0] - 20, aout1[1]], oin[0]!], v.G1]);
    wires.push([[aout2, [oin[1]![0] - 40, aout2[1]], [oin[1]![0] - 40, oin[1]![1]], oin[1]!], v.G2]);
    // outputs
    wires.push([[xout2, [850, xout2[1]]], v.S], [[oout, [850, oout[1]]], v.Cout]);
    // Draw 0-wires first so 1-wires are on top at crossings.
    for (const [pts, val] of [...wires].sort((p, q) => p[1] - q[1])) wire(diag, pts, val);
    // Short leads from each pin into its gate body.
    const leadSpecs: [string, Pt[], number, [number, number]][] = [
      ["XOR", xin1, x1, [a, b]], ["AND", ain1, x1, [a, b]],
      ["XOR", xin2, x2, [v.P, c]], ["AND", ain2, x2, [v.P, c]],
      ["OR", oin, xo, [v.G1, v.G2]],
    ];
    for (const [kind, pins, x, vals] of leadSpecs) {
      pins.forEach((pin, i) => wire(diag, lead(pin, kind, x), vals[i]!));
    }
    const outSpecs: [Pt, number, number][] = [
      [xout1, v.P, x1 + GW], [aout1, v.G1, x1 + GW], [xout2, v.S, x2 + GW], [aout2, v.G2, x2 + GW], [oout, v.Cout, xo + GW],
    ];
    for (const [pinOut, val, x] of outSpecs) wire(diag, [[x, pinOut[1]], pinOut], val);

    for (const [x, y, val] of [[busA, pa, a], [busB, pb, b], [350, xout1[1], v.P], [busC, ain2[1]![1], c]] as const) {
      diag.point(x, y, { dot: true, radius: 3.2, color: val ? HIGH : LOW });
    }

    // Signal values.
    tag(diag, "A", a, left - 6, pa, "right_center");
    tag(diag, "B", b, left - 6, pb, "right_center");
    tag(diag, "C_{in}", c, left - 6, cy, "right_center");
    tag(diag, "P", v.P, 382, xout1[1] - 7, "bottom_center");
    tag(diag, "G_1", v.G1, 610, aout1[1] - 7, "bottom_center");
    tag(diag, "G_2", v.G2, 596, aout2[1] + 7, "top_center");
    tag(diag, "S", v.S, 850 + 6, xout2[1], "left_center");
    tag(diag, "C_{out}", v.Cout, 850 + 6, oout[1], "left_center");

    // The two half adders, outlined.
    const dash = new Style({ fill: "none", stroke: "#888888", strokeWidth: 1.0, dash: "6,4" });
    diag.polygon(rect(x1 - 36, yX1 - 22, GW + 36 + 40, 235), { style: dash, obstacle: false });
    diag.text("*half adder 1*", { size: 12, font: "serif" }).at(x1 - 36, yX1 - 26, "bottom_left");
    diag.polygon(rect(x2 - 36, yX2 - 22, GW + 36 + 40, 275), { style: dash, obstacle: false });
    diag.text("*half adder 2*", { size: 12, font: "serif" }).at(x2 - 36, yX2 - 26, "bottom_left");

    // The trace, one line per gate.
    const rows = [
      String.raw`$P = A \oplus B = ${a} \oplus ${b} = ${v.P}$`,
      String.raw`$G_1 = A \cdot B = ${a} \cdot ${b} = ${v.G1}$`,
      String.raw`$S = P \oplus C_{in} = ${v.P} \oplus ${c} = ${v.S}$`,
      String.raw`$G_2 = P \cdot C_{in} = ${v.P} \cdot ${c} = ${v.G2}$`,
      String.raw`$C_{out} = G_1 + G_2 = ${v.G1} + ${v.G2} = ${v.Cout}$`,
    ];
    diag.text("**Trace for** $A = B = C_{in} = 1$", { size: 13 }).at(70, 400);
    diag.text(rows.join("\n"), { size: 13 }).at(70, 426);
    diag
      .text(String.raw`Check: $A + B + C_{in} = ${a + b + c}$ and $2C_{out} + S = ${2 * v.Cout + v.S}$.`, {
        size: 12, font: "serif", italic: true,
      })
      .at(480, 426);
    // Legend.
    diag.polyline([[480, 480], [520, 480]], { style: new Style({ stroke: HIGH, strokeWidth: 2.4 }), obstacle: false });
    diag.text("logic 1", { size: 12 }).at(528, 480, "left_center");
    diag.polyline([[610, 480], [650, 480]], { style: new Style({ stroke: LOW, strokeWidth: 1.3, dash: "5,3" }), obstacle: false });
    diag.text("logic 0", { size: 12 }).at(658, 480, "left_center");
    diag.caption(
      "**Figure 3:** A full adder from two half adders and an OR gate, with the signals traced for $A = B = C_{in} = 1$",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
