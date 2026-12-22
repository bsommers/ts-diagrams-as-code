/**
 * A product launch plan as a Gantt chart, critical path computed and highlighted.
 *
 * Only the first task has a date. Every other start follows from durations and
 * finish-to-start dependencies, the critical path is found by a forward and a
 * backward pass (zero-slack tasks), and the bars, arrows and milestones on it are
 * drawn in red. Percent complete fills each bar from the left; the dashed line is
 * the status date.
 */
import { Diagram } from "../../src/diagram.js";
import { GanttChart, date } from "../../src/gantt.js";
import { runIfMain } from "../_run.js";

const KICKOFF = date(2026, 3, 2);
const STATUS = date(2026, 3, 30);

function chart(diag: Diagram): GanttChart {
  const g = new GanttChart(diag, { today: STATUS, width: 760, origin: [40, 40] });
  g.phase("Discovery", () => {
    g.task("research", "User research", { start: KICKOFF, duration: 10, progress: 1.0 });
    g.task("spec", "Product spec", { after: "research", duration: 5, progress: 1.0 });
    g.task("arch", "Architecture review", { after: "research", duration: 4, progress: 1.0 });
  });
  g.milestone("signoff", "Spec sign-off", { after: ["spec", "arch"] });
  g.phase("Build", () => {
    g.task("api", "Backend API", { after: "signoff", duration: 20, progress: 0.45 });
    g.task("ui", "Web client", { after: "signoff", duration: 15, progress: 0.6 });
    g.task("data", "Data migration", { after: "signoff", duration: 8, progress: 0.8 });
    g.task("integ", "Integration tests", { after: ["api", "ui"], duration: 6 });
  });
  g.phase("Launch", () => {
    g.task("docs", "Docs and training", { after: "ui", duration: 7 });
    g.task("beta", "Private beta", { after: ["integ", "data"], duration: 10 });
    g.task("fix", "Beta fixes", { after: "beta", duration: 5 });
  });
  g.milestone("ga", "General availability", { after: ["fix", "docs"] });
  return g;
}

export function diagram(): Diagram {
  return Diagram.run("Launch plan Gantt chart", { theme: "pastel_light" }, (diag) => {
    const g = chart(diag);
    const layout = g.draw();
    const labels = new Map(g.tasks.map((t) => [t.id, t.label] as const));
    const path = layout.schedule.criticalPath.map((t) => labels.get(t)!).join(" \u2192 ");
    diag.caption(
      `**Figure 1:** A ${layout.schedule.finish.daysSince(layout.schedule.start)}-day launch plan. ` +
        `Critical path (red, zero slack): ${path}`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
