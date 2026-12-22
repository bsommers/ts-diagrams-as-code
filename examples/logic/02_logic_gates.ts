/**
 * The six basic logic gate symbols, and a half adder built from two of them.
 *
 * Each gate is a free path in the distinctive-shape (ANSI/IEEE 91) notation: a
 * flat back and round front for AND, a curved back for OR, a second curved back
 * for XOR, a triangle for NOT, and a small circle on the output for the inverting
 * forms. A half adder adds two bits with an XOR for the sum and an AND for the
 * carry; its truth table is computed from the two gate functions.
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
const FUNCTIONS: Record<string, string> = {
  AND: "$Y = A \\cdot B$",
  OR: "$Y = A + B$",
  NOT: "$Y = \\neg A$",
  NAND: "$Y = \\neg(A \\cdot B)$",
  NOR: "$Y = \\neg(A + B)$",
  XOR: "$Y = A \\oplus B$",
};

export function diagram(): Diagram {
  return Diagram.run("Logic gate symbols and a half adder", { theme: "paper" }, (diag) => {
    // --- the six gates, in two rows of three -------------------------------------------------
    const order = ["AND", "OR", "NOT", "NAND", "NOR", "XOR"];
    const [colW, rowH] = [250.0, 130.0];
    order.forEach((kind, k) => {
      const x = 70 + (k % 3) * colW;
      const y = 60 + Math.floor(k / 3) * rowH;
      gate(diag, kind, x, y);
      diag.text(`**${kind}**`, { size: 14, align: "center" }).at(x + GW / 2, y + GH + 12, "top_center");
      diag.text(FUNCTIONS[kind]!, { size: 12, align: "center" }).at(x + GW / 2, y + GH + 32, "top_center");
    });

    // --- the half adder ---------------------------------------------------------------------
    const top = 372.0;
    diag.text("**Half adder**", { size: 16 }).at(70, top - 24, "bottom_left");
    const gx = 330.0;
    const [yXor, yAnd] = [top + 10, top + 110];
    const [xin] = gate(diag, "XOR", gx, yXor);
    const [ain] = gate(diag, "AND", gx, yAnd);
    const xIn = 120.0;
    const [busA, busB] = [205.0, 245.0];
    const [ya, yb] = [xin[0]![1], xin[1]![1]];
    // A feeds the first input of both gates, B the second input of both.
    diag.polyline([[xIn, ya], [xin[0]![0], ya]], { style: WIRE, obstacle: false });
    diag.polyline([[busA, ya], [busA, ain[0]![1]], [ain[0]![0], ain[0]![1]]], { style: WIRE, obstacle: false });
    diag.polyline([[xIn, yb], [busB, yb]], { style: WIRE, obstacle: false });
    diag.polyline([[busB, yb], [xin[1]![0], yb]], { style: WIRE, obstacle: false });
    diag.polyline([[busB, yb], [busB, ain[1]![1]], [ain[1]![0], ain[1]![1]]], { style: WIRE, obstacle: false });
    diag.point(busA, ya, { dot: true, radius: 3 });
    diag.point(busB, yb, { dot: true, radius: 3 });
    diag.text("$A$", { size: 15 }).at(xIn - 8, ya, "right_center");
    diag.text("$B$", { size: 15 }).at(xIn - 8, yb, "right_center");
    const outX = gx + GW + STUB + 2 * BUBBLE_R * 0;
    for (const [yy, name, tag] of [[yXor + GH / 2, "$S$", "sum"], [yAnd + GH / 2, "$C$", "carry"]] as const) {
      diag.polyline([[outX, yy], [outX + 60, yy]], { style: WIRE, obstacle: false });
      diag.text(name, { size: 15 }).at(outX + 68, yy, "left_center");
      diag.text(`(${tag})`, { size: 11, font: "serif", italic: true }).at(outX + 90, yy, "left_center");
    }

    // --- its truth table, computed from the two gate functions ---------------------------------
    const [tx, ty, cw, ch] = [640.0, top - 10, 44.0, 28.0];
    const heads = ["$A$", "$B$", "$C$", "$S$"];
    heads.forEach((h, j) => {
      diag.polygon(rect(tx + j * cw, ty, cw, ch), h, { style: new Style({ fill: "#D9DCE3", strokeWidth: 1.2, fontSize: 13 }) });
    });
    ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).forEach(([a, b], i) => {
      const [s, c] = [a ^ b, a & b];
      [a, b, c, s].forEach((v, j) => {
        const shade = j >= 2 && v ? "#BFD3EC" : "#FFFFFF";
        diag.polygon(rect(tx + j * cw, ty + ch * (i + 1), cw, ch), String(v), {
          style: new Style({ fill: shade, strokeWidth: 1.0, fontSize: 13 }),
        });
      });
    });
    diag.text("$S = A \\oplus B,\\quad C = A \\cdot B$", { size: 13, align: "center" }).at(tx + 2 * cw, ty + ch * 5 + 10, "top_center");
    diag.text("$2C + S = A + B$", { size: 12, font: "serif", italic: true, align: "center" }).at(tx + 2 * cw, ty + ch * 5 + 34, "top_center");

    diag.caption(
      "**Figure 2:** The six basic gate symbols; a half adder adds two bits with an XOR (sum) and an AND (carry)",
      { smallCaps: true },
    );
  });
}

function rect(x: number, y: number, w: number, h: number): [number, number][] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

runIfMain(import.meta.url, diagram);
