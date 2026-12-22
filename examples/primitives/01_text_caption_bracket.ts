/** Free text, a caption and brackets (PRIM-01). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Text, caption and brackets", { theme: "paper" }, (diag) => {
    diag.text("**Scheduler queues**", { size: 15 }).at(60, 40);
    const ready = diag.shape("Ready", { width: 110, height: 44 }).at(60, 80);
    const waiting = diag.shape("Waiting", { width: 110, height: 44 }).below(ready, { margin: 16 });
    const blocked = diag.shape("Blocked", { width: 110, height: 44 }).below(waiting, { margin: 16 });
    const done = diag.shape("Done", { width: 110, height: 44 }).below(blocked, { margin: 40 });

    // A brace along the three live queues, and a square bracket under the lot.
    diag.bracket("runnable or\nwaiting on I/O", { side: "right" }).spanning(ready, blocked);
    diag.bracket("all states", { side: "bottom", shape: "square" }).spanning(ready, done, 14);
    diag.bracket("", { side: "left", shape: "round" }).spanning(ready, blocked);

    diag
      .text(
        "A task leaves *Blocked* when its resource is released;\n" +
          "the wait is bounded by $t_{max} = \\sum_{i} c_i$.",
        { size: 12, maxWidth: 260 },
      )
      .rightOf(waiting, { margin: 150 });
    diag.text("serif italic, for remarks", { font: "serif", italic: true }).rightOf(done, { margin: 150 });
    diag.caption("**Figure 1:** Task states of the scheduler", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
