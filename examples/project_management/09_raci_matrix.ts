/**
 * A RACI matrix: who is Responsible, Accountable, Consulted and Informed per task.
 *
 * Roles run across, tasks down. The script checks the two RACI rules before it
 * draws anything: every task has exactly one Accountable role and at least one
 * Responsible role. The rightmost column counts the Consulted and Informed roles
 * per task, and the footer totals each role's load (R and A), so an overloaded role
 * shows up as a long row of R. A combined `A/R` means one role both owns and does.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { textWidth } from "../../src/text/metrics.js";
import { runIfMain } from "../_run.js";

const ROLES = ["Sponsor", "Product mgr", "Tech lead", "Developer", "QA", "Ops"];
// phase -> (task, assignments in ROLES order; "" = no involvement)
const PLAN = new Map<string, [string, string[]][]>([
  [
    "Initiate",
    [
      ["Approve business case", ["A", "R", "C", "", "", "I"]],
      ["Define scope and requirements", ["I", "A/R", "C", "C", "C", ""]],
    ],
  ],
  [
    "Build",
    [
      ["Design architecture", ["", "C", "A/R", "C", "I", "C"]],
      ["Implement features", ["", "I", "A", "R", "C", ""]],
      ["Write and run test plan", ["", "I", "C", "C", "A/R", ""]],
    ],
  ],
  [
    "Release",
    [
      ["Go / no-go decision", ["A", "R", "C", "I", "C", "C"]],
      ["Deploy to production", ["I", "I", "A", "C", "C", "R"]],
      ["Operate and monitor", ["I", "I", "C", "C", "", "A/R"]],
    ],
  ],
]);
const COLOURS = new Map<string, [string, string]>([
  // letter -> (fill, ink)
  ["R", ["#4F81BD", "#FFFFFF"]],
  ["A", ["#C0392B", "#FFFFFF"]],
  ["C", ["#F2D16B", "#4A3B00"]],
  ["I", ["#D5DAE1", "#3F4753"]],
]);
const [ROW_H, COL_W] = [34, 92];
const [X0, Y0] = [40, 40];

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function validate(): void {
  for (const tasks of PLAN.values()) {
    for (const [task, cells] of tasks) {
      if (cells.length !== ROLES.length) throw new Error(task);
      const letters = cells.map((c) => c.replaceAll("/", ""));
      const accountable = letters.filter((c) => c.includes("A")).length;
      const responsible = letters.filter((c) => c.includes("R")).length;
      if (accountable !== 1) throw new Error(`${task}: ${accountable} accountable roles`);
      if (responsible < 1) throw new Error(`${task}: nobody responsible`);
    }
  }
}

export function diagram(): Diagram {
  validate();
  const tasks: [string, string, string[]][] = [];
  for (const [ph, items] of PLAN) for (const [t, c] of items) tasks.push([ph, t, c]);
  const labelW = Math.max(...tasks.map(([, t]) => textWidth(t, 13))) + 36;
  const statW = 96;
  const gridX = X0 + labelW;
  const statX = gridX + ROLES.length * COL_W;
  const top = Y0 + 44;
  return Diagram.run("RACI matrix", { theme: "pastel_light" }, (diag) => {
    // Header.
    diag.polygon(rect(X0, Y0, statX + statW, top), { style: new Style({ fill: "#2F3B52", stroke: "none" }), z: -2 });
    diag.text("**Task**", { size: 13, color: "#FFFFFF" }).at(X0 + 12, Y0 + 22, "left_center");
    ROLES.forEach((role, j) => {
      diag.text(`**${role}**`, { size: 12, color: "#FFFFFF" }).at(gridX + j * COL_W + COL_W / 2, Y0 + 22, "center");
    });
    diag.text("**C / I count**", { size: 12, color: "#FFFFFF" }).at(statX + statW / 2, Y0 + 22, "center");
    const rLoad: number[] = ROLES.map(() => 0);
    const aLoad: number[] = ROLES.map(() => 0);
    let y = top;
    let lastPhase: string | null = null;
    for (const [ph, task, cells] of tasks) {
      if (ph !== lastPhase) {
        diag.polygon(rect(X0, y, statX + statW, y + 24), { style: new Style({ fill: "#E4E8EF", stroke: "none" }), z: -2 });
        diag.text(`**${ph}**`, { size: 12, color: "#2F3B52" }).at(X0 + 12, y + 12, "left_center");
        y += 24;
        lastPhase = ph;
      }
      diag.polygon(rect(X0, y, statX + statW, y + ROW_H), {
        style: new Style({ fill: "none", stroke: "#D3D8E0", strokeWidth: 0.8 }),
        z: -3,
      });
      diag.text(task, { size: 13 }).at(X0 + 24, y + ROW_H / 2, "left_center");
      cells.forEach((cell, j) => {
        if (!cell) return;
        const parts = cell.split("/");
        const cx = gridX + j * COL_W + COL_W / 2;
        const w = 26;
        const total = parts.length * w + (parts.length - 1) * 4;
        parts.forEach((letter, k) => {
          const [fill, ink] = COLOURS.get(letter)!;
          const bx = cx - total / 2 + k * (w + 4);
          diag.polygon(rect(bx, y + 5, bx + w, y + ROW_H - 5), { style: new Style({ fill, stroke: "none" }), z: 1 });
          diag.text(`**${letter}**`, { size: 13, color: ink, z: 3 }).at(bx + w / 2, y + ROW_H / 2, "center");
          if (letter === "R") rLoad[j]! += 1;
          if (letter === "A") aLoad[j]! += 1;
        });
      });
      const cN = cells.filter((c) => c.includes("C")).length;
      const iN = cells.filter((c) => c.includes("I")).length;
      diag.text(`${cN} C  /  ${iN} I`, { size: 12, color: "#4B5563" }).at(statX + statW / 2, y + ROW_H / 2, "center");
      y += ROW_H;
    }
    // Footer: load per role.
    for (const [label, series, dy] of [["Responsible (R)", rLoad, 0], ["Accountable (A)", aLoad, 26]] as const) {
      const fy = y + 10 + dy;
      diag.text(`**${label}**`, { size: 12 }).at(X0 + 12, fy + 11, "left_center");
      series.forEach((n, j) => {
        diag
          .text(`**${n}**`, { size: 13, color: n === Math.max(...series) && n > 0 ? "#C0392B" : "#2F3B52" })
          .at(gridX + j * COL_W + COL_W / 2, fy + 11, "center");
      });
    }
    let best = 0;
    for (let j = 1; j < ROLES.length; j++) {
      if (rLoad[j]! > rLoad[best]! || (rLoad[j] === rLoad[best] && -j > -best)) best = j;
    }
    const busiest = ROLES[best]!;
    const ly = y + 10 + 26 + 40;
    let lx = X0;
    for (const [letter, word] of [
      ["R", "Responsible: does the work"],
      ["A", "Accountable: owns the outcome, one per task"],
      ["C", "Consulted: two-way input"],
      ["I", "Informed: one-way updates"],
    ] as const) {
      const [fill, ink] = COLOURS.get(letter)!;
      diag.polygon(rect(lx, ly - 9, lx + 22, ly + 9), { style: new Style({ fill, stroke: "none" }), z: 1 });
      diag.text(`**${letter}**`, { size: 12, color: ink, z: 3 }).at(lx + 11, ly, "center");
      diag.text(word, { size: 11 }).at(lx + 30, ly, "left_center");
      lx += 30 + textWidth(word, 11) + 26;
    }
    diag.caption(
      `**Figure 9:** RACI matrix, ${tasks.length} tasks and ${ROLES.length} roles; each task has exactly one ` +
        `Accountable role, and ${busiest} carries the most Responsible work (${Math.max(...rLoad)} tasks)`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
