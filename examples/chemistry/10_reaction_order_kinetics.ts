/** Reaction order kinetics (chemistry domain): zero-, first- and second-order decay with the plot that straightens each. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyExp, pyLog } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [A0, T_HALF] = [1.0, 10.0];
const K0 = A0 / (2 * T_HALF);
const K1 = pyLog(2) / T_HALF;
const K2 = 1 / (A0 * T_HALF);
const [RED, BLUE, GREEN] = ["#9C2F2F", "#1F2F57", "#2E6B3F"];
const TMAX = 40.0;

const zero = (t: number): number => Math.max(A0 - K0 * t, 0.0);
const first = (t: number): number => A0 * pyExp(-K1 * t);
const second = (t: number): number => A0 / (1 + A0 * K2 * t);

const ORDERS: [string, (t: number) => number, string][] = [["zero", zero, RED], ["first", first, BLUE], ["second", second, GREEN]];

export function diagram(): Diagram {
  return Diagram.run("Reaction order kinetics", { theme: "paper" }, (diag) => {
    // (a) concentration against time
    const a = new Plot(diag, { x: [0, TMAX], y: [0, 1.05], origin: [80, 370], size: [360, 240] });
    a.grid({ xstep: 10, ystep: 0.25 });
    a.axes({ xlabel: "$t$ (s)", ylabel: "$[\\mathrm{A}]$ (M)", xstep: 10, ystep: 0.25, throughZero: false });
    for (const [, f, color] of ORDERS) a.function(f, 0, TMAX, { stroke: color, width: 2.4 });
    a.vline(T_HALF, { stroke: "#888888", width: 0.9 });
    a.hline(0.5, { stroke: "#888888", width: 0.9 });
    a.dot(T_HALF, 0.5, { radius: 4.0 });
    a.label(T_HALF, 0.5, "first half-life, 10 s", { size: 12, anchor: "bottom_left", dx: 8, dy: -10 });
    a.label(16, 0.16, "zero order", { size: 12, anchor: "right_center", color: RED, dx: -6, dy: 8 });
    a.label(33, 0.185, "first order", { size: 12, anchor: "center", color: BLUE });
    a.label(27, 0.30, "second order", { size: 12, anchor: "bottom_left", color: GREEN });
    diag.text("**(a)** $[\\mathrm{A}]$ against $t$", { size: 14 }).at(40, 78, "left_center");

    // (b) ln[A] against time
    const b = new Plot(diag, { x: [0, TMAX], y: [-3, 0.5], origin: [570, 290], size: [330, 120] });
    b.grid({ xstep: 10, ystep: 1 });
    b.axes({ xlabel: "$t$ (s)", ylabel: "$\\ln[\\mathrm{A}]$", xstep: 10, ystep: 1, throughZero: false, size: 10 });
    for (const [name, f, color] of ORDERS) {
      b.function((t) => pyLog(Math.max(f(t), 1e-12)), 0, TMAX, { stroke: color, width: name === "first" ? 2.2 : 1.5, dash: name === "first" ? "" : "5,4" });
    }
    b.label(1, -2.45, `slope $= -k_1 = -${ff(K1, 4)}$ /s`, { size: 11, anchor: "left_center", color: BLUE });
    diag.text("**(b)** first order is straight in $\\ln[\\mathrm{A}]$", { size: 14 }).at(540, 78, "left_center");

    // (c) 1/[A] against time
    const c = new Plot(diag, { x: [0, TMAX], y: [0, 6], origin: [570, 520], size: [330, 120] });
    c.grid({ xstep: 10, ystep: 2 });
    c.axes({ xlabel: "$t$ (s)", ylabel: "$1/[\\mathrm{A}]$ (/M)", xstep: 10, ystep: 2, throughZero: false, size: 10 });
    for (const [name, f, color] of ORDERS) {
      c.function((t) => (f(t) > 1e-9 ? 1 / f(t) : 1e9), 0, TMAX, {
        stroke: color, width: name === "second" ? 2.2 : 1.5, dash: name === "second" ? "" : "5,4", n: 800,
      });
    }
    c.label(18, 0.9, `slope $= +k_2 = ${ff(K2, 3)}$ /(M s)`, { size: 12, anchor: "left_center", color: GREEN });
    diag.text("**(c)** second order is straight in $1/[\\mathrm{A}]$", { size: 14 }).at(540, 342, "left_center");

    // Summary table.
    const y0 = 440;
    const rows: string[][] = [
      ["**order**", "**rate law**", "**integrated**", "**straight plot (slope)**", "**half-life**"],
      ["0", "$\\mathrm{rate} = k$", "$[\\mathrm{A}] = [\\mathrm{A}]_0 - kt$", "$[\\mathrm{A}]$ vs $t$ ($-k$)", "$[\\mathrm{A}]_0 / 2k$"],
      ["1", "$\\mathrm{rate} = k[\\mathrm{A}]$", "$\\ln[\\mathrm{A}] = \\ln[\\mathrm{A}]_0 - kt$", "$\\ln[\\mathrm{A}]$ vs $t$ ($-k$)", "$\\ln 2 / k$"],
      ["2", "$\\mathrm{rate} = k[\\mathrm{A}]^2$", "$1/[\\mathrm{A}] = 1/[\\mathrm{A}]_0 + kt$", "$1/[\\mathrm{A}]$ vs $t$ ($+k$)", "$1/(k[\\mathrm{A}]_0)$"],
    ];
    // Table sits under panel (a); the right-hand column is taken by (b) and (c).
    const cols = [30, 82, 180, 345, 470];
    rows.forEach((row, r) => {
      row.forEach((text, i) => {
        diag.text(text, { size: 12 }).at(cols[i]!, y0 + 28 + r * 28, "left_center");
      });
    });
    diag.text("units of $k$:  zero order M/s,  first order /s,  second order /(M s)", { size: 12 }).at(30, y0 + 28 + 4 * 28, "left_center");
    diag
      .text(
        "Only the first half-life is the same. The next halving takes 5 s (zero), 10 s (first)\n" +
          "and 20 s (second) from 0.50 M, because the half-life of a second-order reaction\n" +
          "grows as $[\\mathrm{A}]$ falls and that of a zero-order reaction shrinks.\n" +
          "In (b) and (c) the dashed curves are the other two orders: they bend.",
        { size: 12 },
      )
      .at(30, y0 + 28 + 5 * 28 - 6, "top_left");
    diag.caption("**Figure 10:** Zero-, first- and second-order decay of A with the same first half-life, and the plot that straightens each", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
