/**
 * Lambda versus Kappa architecture (DATA ENGINEERING domain).
 * Lambda keeps two code paths: a batch layer recomputes views from an immutable
 * master dataset and a speed layer covers the recent gap; the serving layer
 * merges both at query time. Kappa keeps one path: a long-retention log is the
 * system of record, one stream job maintains the view, and a fix or new logic
 * is deployed as a second job that replays the log into a new table.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const BATCH = new Style({ fill: "#DCEBFA", fontSize: 12 });
const SPEED = new Style({ fill: "#FBEFCB", fontSize: 12 });
const SERVE = new Style({ fill: "#D5EFD9", fontSize: 12 });
const ARROW = { routing: "orthogonal", width: 1.4 };
const [W, H] = [170.0, 54.0];

export function diagram(): Diagram {
  return Diagram.run("Lambda versus Kappa Architecture", { theme: "paper" }, (diag) => {
    diag.band("Lambda: batch layer + speed layer", { notes: ["Two codebases must", "agree on the logic."], minWidth: 900 }, () => {
      const src = diag.shape("Event sources", { width: W, height: H, icon: "server" }).at(60, 100);
      const master = diag.shape("**Master dataset**\nimmutable, object store", { width: W, height: H, style: BATCH }).at(290, 90);
      const batch = diag.shape("**Batch views**\nSpark, recomputed nightly", { width: W, height: H, style: BATCH }).at(520, 90);
      const fast = diag.shape("**Speed layer**\nFlink, incremental", { width: W, height: H, style: SPEED }).at(290, 190);
      const rt = diag.shape("**Realtime views**\nlast few hours only", { width: W, height: H, style: SPEED }).at(520, 190);
      const serve = diag.shape("**Serving layer**\nmerge batch + realtime", { width: W, height: H, style: SERVE }).at(760, 140);
      const q1 = diag.shape("Queries", { width: 100, height: H, icon: "dashboard" }).at(990, 140);
      diag.fanOut(src, [master, fast], { trunk: 40, ...ARROW });
      diag.connect(master, batch, { label: "batch", ...ARROW });
      diag.connect(fast, rt, { label: "stream", ...ARROW });
      diag.fanIn([batch, rt], serve, { trunk: 40, ...ARROW });
      diag.connect(serve, q1, ARROW);
    });
    diag.band("Kappa: one log, one stream job", { notes: ["Reprocess by replaying", "the log, not a batch job."], minWidth: 900 }, () => {
      const src2 = diag.shape("Event sources", { width: W, height: H, icon: "server" }).at(60, 380);
      const log = diag.shape("**Kafka log**\nretained or tiered", { width: W, height: H, style: BATCH }).at(290, 380);
      const v1 = diag.shape("**Stream job v1**\nserving traffic", { width: W, height: H, style: SPEED }).at(520, 340);
      const v2 = diag.shape("**Stream job v2**\nreplay from offset 0", { width: W, height: H, style: SPEED, dash: "5,3" }).at(520, 420);
      const t1 = diag.shape("Table v1", { width: 110, height: H, kind: "cylinder", style: SERVE }).at(780, 340);
      const t2 = diag.shape("Table v2", { width: 110, height: H, kind: "cylinder", style: SERVE }).at(780, 420);
      const q2 = diag.shape("Queries", { width: 100, height: H, icon: "dashboard" }).at(990, 380);
      diag.connect(src2, log, ARROW);
      diag.fanOut(log, [v1, v2], { trunk: 40, ...ARROW });
      diag.connect(v1, t1, ARROW);
      diag.connect(v2, t2, ARROW);
      diag.connect(t1, q2, ARROW);
      diag.connect(t2, q2, { label: "swap when caught up", style: "dashed", ...ARROW });
    });
  });
}

runIfMain(import.meta.url, diagram);
