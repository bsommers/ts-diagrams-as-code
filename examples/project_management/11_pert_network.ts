/**
 * A PERT / CPM activity network, with the critical path from the Gantt scheduler.
 *
 * Each node is one activity: early start and finish in the top corners, late start
 * and finish in the bottom corners, duration under the name and the slack at the
 * foot. The numbers come from `schedule` in the gantt module, the same
 * critical-path method that draws the Gantt chart in example 01, so the two views
 * of one plan can never disagree. Zero-slack activities and the links that drive
 * them are red; the column of a node is its longest-path depth.
 */
import { Diagram } from "../../src/diagram.js";
import { type PyDate, Task, date, schedule } from "../../src/gantt.js";
import { Style } from "../../src/style.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const START = date(2026, 6, 1);

// id, name, duration (days), predecessors, row (vertical position, in rows)
const PLAN: [string, string, number, string[], number][] = [
  ["A", "Requirements", 5, [], 1.0],
  ["B", "System design", 7, ["A"], 0.5],
  ["C", "Procure hardware", 10, ["A"], 2.0],
  ["D", "Build backend", 12, ["B"], 0.0],
  ["E", "Build web client", 8, ["B"], 1.0],
  ["F", "Install environment", 6, ["C"], 2.0],
  ["G", "Integration test", 5, ["D", "E", "F"], 1.0],
  ["H", "Deploy", 3, ["G"], 1.0],
];
const [NODE_W, NODE_H, GAP_X, ROW_H] = [142, 80, 66, 106];
const [X0, Y0] = [40, 40];
const [RED, INK, GREY] = ["#C0392B", "#2F3B52", "#7A8394"];

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** An orthogonal polyline with a filled head on its last, horizontal segment. */
function arrow(diag: Diagram, pts: [number, number][], colour: string, width: number): void {
  const [tx, ty] = pts[pts.length - 1]!;
  const base: [number, number] = [tx - 9, ty];
  const path = [...pts.slice(0, -1), base];
  diag.path("M " + path.map(([x, y]) => `${pyFormatFixed(x, 2)} ${pyFormatFixed(y, 2)}`).join(" L "), {
    style: new Style({ fill: "none", stroke: colour, strokeWidth: width }),
    z: 1,
  });
  diag.polygon([[tx, ty], [tx - 9, ty - 5], [tx - 9, ty + 5]], { style: new Style({ fill: colour, stroke: "none" }), z: 2 });
}

export function diagram(): Diagram {
  const tasks = PLAN.map(([i, n, d, p]) => new Task(i, n, d, p.length === 0 ? START : null, p));
  const sched = schedule(tasks);
  const level = new Map<string, number>();
  for (const [tid, , , preds] of PLAN) {
    level.set(tid, 1 + Math.max(-1, ...preds.map((p) => level.get(p)!)));
  }
  const row = new Map(PLAN.map((t) => [t[0], t[4]] as const));
  const day = (d: PyDate): number => d.daysSince(START);
  const box = (tid: string): [number, number] => {
    const x = X0 + level.get(tid)! * (NODE_W + GAP_X);
    const y = Y0 + row.get(tid)! * ROW_H;
    return [x, y];
  };
  return Diagram.run("PERT network with critical path", { theme: "pastel_light" }, (diag) => {
    const links = new Set(sched.criticalLinks.map(([a, b]) => `${a}\u0000${b}`));
    const inLinks = (p: string, t: string): boolean => links.has(`${p}\u0000${t}`);
    // Arrows first (drawn below nodes).
    const edges: [string, string][] = [];
    for (const t of PLAN) for (const p of t[3]) edges.push([p, t[0]]);
    // critical links drawn last, on top
    const sorted = [...edges].sort((a, b) => Number(inLinks(a[0], a[1])) - Number(inLinks(b[0], b[1])));
    for (const [p, tid] of sorted) {
      const [px, py] = box(p);
      const [sx, sy] = box(tid);
      const xMid = px + NODE_W + GAP_X / 2;
      const [y0, y1] = [py + NODE_H / 2, sy + NODE_H / 2];
      const crit = inLinks(p, tid);
      let pts: [number, number][] = [[px + NODE_W, y0], [xMid, y0], [xMid, y1], [sx, y1]];
      if (y0 === y1) pts = [[px + NODE_W, y0], [sx, y1]];
      arrow(diag, pts, crit ? RED : GREY, crit ? 2.2 : 1.3);
    }
    for (const [tid, name, dur] of PLAN) {
      const s = sched.tasks.get(tid)!;
      const [x, y] = box(tid);
      const crit = s.critical;
      diag.polygon(rect(x, y, x + NODE_W, y + NODE_H), {
        style: new Style({ fill: crit ? "#FDECEA" : "#FFFFFF", stroke: crit ? RED : INK, strokeWidth: crit ? 2.2 : 1.3 }),
        z: 0,
      });
      diag.polygon(rect(x, y + 22, x + NODE_W, y + 23), { style: new Style({ fill: crit ? RED : INK, stroke: "none" }), z: 1 });
      diag.polygon(rect(x, y + NODE_H - 22, x + NODE_W, y + NODE_H - 21), { style: new Style({ fill: crit ? RED : INK, stroke: "none" }), z: 1 });
      diag.text(String(day(s.start)), { size: 11, color: GREY }).at(x + 8, y + 11, "left_center");
      diag.text(String(day(s.finish)), { size: 11, color: GREY }).at(x + NODE_W - 8, y + 11, "right_center");
      diag.text(`**${tid}  ${name}**`, { size: 12 }).at(x + NODE_W / 2, y + 33, "center");
      diag.text(`${dur} d`, { size: 11, color: GREY }).at(x + NODE_W / 2, y + 48, "center");
      diag.text(String(day(s.latestStart)), { size: 11, color: GREY }).at(x + 8, y + NODE_H - 11, "left_center");
      diag.text(String(day(s.latestFinish)), { size: 11, color: GREY }).at(x + NODE_W - 8, y + NODE_H - 11, "right_center");
      diag.text(`slack ${s.slack}`, { size: 11, color: crit ? RED : GREY }).at(x + NODE_W / 2, y + NODE_H - 11, "center");
    }
    const ly = Y0 + 2 * ROW_H + NODE_H + 28;
    diag
      .text("Corners: early start | early finish above, late start | late finish below, in days from project start.", {
        size: 11,
        color: "#4B5563",
      })
      .at(X0, ly, "left_center");
    const path = sched.criticalPath.join(" > ");
    const total = sched.finish.daysSince(sched.start);
    diag.caption(
      `**Figure 11:** PERT network of ${PLAN.length} activities, ${total} days. ` +
        `Critical path ${path} (zero slack); activities off it, such as F, have slack`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
