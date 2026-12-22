/**
 * A linear program and its feasible region, beside the model-solver-solution chain.
 *
 * The plot is computed from the model: each constraint line is clipped to the
 * plot window, the feasible polygon is the window cut by every half-plane, and
 * the optimum is the vertex of that polygon with the largest objective value.
 * Dashed level lines of the objective show why that vertex is the last one reached.
 */
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type P = [number, number];

// Constraints a . x <= b with their labels, and the objective c . x to maximise.
const CONSTRAINTS: [P, number, string][] = [
  [[1.0, 2.0], 10.0, "$x_1 + 2x_2 \\leq 10$"],
  [[3.0, 2.0], 18.0, "$3x_1 + 2x_2 \\leq 18$"],
  [[1.0, 0.0], 5.0, "$x_1 \\leq 5$"],
];
const OBJECTIVE: P = [1.0, 1.0];
const [X_MAX, Y_MAX] = [7.0, 6.0];
const [ORIGIN, SCALE]: [P, number] = [[90.0, 340.0], 44.0]; // px of the model origin, and px per model unit
const LINE = new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 1.3 });
const LEVEL = new Style({ fill: "none", stroke: "#8A5A00", strokeWidth: 0.9, dash: "5,4" });
const AXIS = { routing: "direct", width: 1.2, head: "stealth" };

/** Python's `format(x, "g")` for a float. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

function px(p: P): P {
  return [ORIGIN[0] + p[0] * SCALE, ORIGIN[1] - p[1] * SCALE];
}

function value(a: P, p: P): number {
  return a[0] * p[0] + a[1] * p[1];
}

/** The part of a convex `polygon` where a . x <= b (Sutherland-Hodgman). */
function clip(polygon: P[], a: P, b: number): P[] {
  const out: P[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!;
    const [fp, fq] = [value(a, p) - b, value(a, q) - b];
    if (fp <= 0) out.push(p);
    if (fp * fq < 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  });
  return out;
}

/** The two ends of the line a . x = b inside the plot window, left to right. */
function chord(a: P, b: number): P[] {
  const window: P[] = [[0.0, 0.0], [X_MAX, 0.0], [X_MAX, Y_MAX], [0.0, Y_MAX]];
  const ends = clip(window, a, b).filter((p) => Math.abs(value(a, p) - b) < 1e-9);
  return ends.sort((p, q) => (p[0] !== q[0] ? p[0] - q[0] : p[1] - q[1]));
}

export function diagram(): Diagram {
  let feasible: P[] = [[0.0, 0.0], [X_MAX, 0.0], [X_MAX, Y_MAX], [0.0, Y_MAX]];
  for (const [a, b] of CONSTRAINTS) feasible = clip(feasible, a, b);
  let best = feasible[0]!;
  for (const p of feasible) if (value(OBJECTIVE, p) > value(OBJECTIVE, best)) best = p;
  const zBest = value(OBJECTIVE, best);

  return Diagram.run("Feasible region of a linear program", { theme: "paper" }, (diag) => {
    diag.polygon(feasible.map(px), { style: new Style({ fill: "#DCE6F2", stroke: "none" }), z: -1 });
    const ticks: string[] = [];
    for (let i = 1; i < Math.trunc(X_MAX) + 1; i++) ticks.push(`M ${pyRepr(px([i, 0])[0])} ${pyRepr(ORIGIN[1])} v 4`);
    for (let i = 1; i < Math.trunc(Y_MAX) + 1; i++) ticks.push(`M ${pyRepr(ORIGIN[0])} ${pyRepr(px([0, i])[1])} h -4`);
    diag.path(ticks.join(" "), { style: new Style({ fill: "none", strokeWidth: 0.9 }) });

    // Level lines of the objective, the last one through the optimum.
    for (const z of [2.0, 4.0, zBest]) {
      const [low, high] = chord(OBJECTIVE, z) as [P, P];
      diag.polyline([px(low), px(high)], { style: LEVEL });
      const name = z === zBest ? "z^*" : "z";
      const end = px(high);
      diag.text(`$${name} = ${g(z)}$`, { size: 11, color: "#8A5A00" }).at(end[0], end[1] + 9, "top_center");
    }
    const anchors = ["left_center", "bottom_center", "bottom_center"];
    const dxs = [6, 0, 0];
    const dys = [0, -6, -6];
    CONSTRAINTS.forEach(([a, b, label], i) => {
      const [anchor, dx, dy] = [anchors[i]!, dxs[i]!, dys[i]!];
      const [low, high] = chord(a, b) as [P, P];
      diag.polyline([px(low), px(high)], { style: LINE });
      // The label goes at the end of the line that is away from the axes.
      const end = anchor === "left_center" ? px(high) : px(-high[1] < -low[1] ? high : low);
      diag.text(label, { size: 12 }).at(end[0] + dx, end[1] + dy, anchor);
    });

    diag.connect(ORIGIN, px([X_MAX + 0.45, 0]), { ...AXIS });
    diag.connect(ORIGIN, px([0, Y_MAX + 0.45]), { ...AXIS });
    diag.text("$x_1$", { size: 14 }).at(...(px([X_MAX + 0.6, 0]) as P), "left_center");
    diag.text("$x_2$", { size: 14 }).at(...(px([0, Y_MAX + 0.6]) as P), "bottom_center");

    // The objective direction, drawn from one level line to the next.
    diag.connect(px([1, 1]), px([2, 2]), { routing: "direct", width: 1.6, color: "#8A5A00" });
    diag.text("$c$", { size: 14, color: "#8A5A00" }).at(...(px([1.38, 1.62]) as P), "bottom_right");

    const optimum = diag.point(...(px(best) as P), { dot: true, radius: 3.5 });
    const above = px([best[0], best[1] + 2.0]);
    const note = diag.leader("optimum $x^*$", optimum, above, { anchor: "center", size: 12 });

    const model = diag.shape("**Model**\n$\\max\\; z = x_1 + x_2$\n$A x \\leq b,\\; x \\geq 0$", { width: 150, height: 66 }).at(550, 282);
    const solver = diag.shape("**Solver**\nsimplex method", { width: 150, height: 50 }).at(550, 182);
    const [x, y] = best.map(g);
    const solution = diag.shape(`**Solution**\n$x^* = (${x}, ${y}),\\; z^* = ${g(zBest)}$`, { width: 150, height: 50 });
    solution.at(550, above[1], "left_center");
    diag.edge({ width: 1.2 }).connect(model, solver);
    diag.edge({ width: 1.2 }).connect(solver, solution);
    // The model defines the shaded region; the solution is its best vertex.
    const inside = px([4.5, 0.57]);
    diag.connect(model.anchor("left", 0.5), inside, {
      routing: "direct", width: 0.9, style: "dashed", label: "feasible set",
    });
    diag.connect(solution, note, { routing: "direct", width: 0.9, style: "dashed" });

    diag.caption(
      "**Figure 11:** A linear program: its feasible region, level lines of the objective, " +
        "and the optimum the solver returns",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
