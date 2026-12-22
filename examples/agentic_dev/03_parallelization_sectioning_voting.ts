/**
 * Parallelization, in its two variants from Anthropic's "Building effective agents".
 *
 * Sectioning splits a task into independent subtasks that run at the same time.
 * Voting runs the same task several times and aggregates the answers for higher
 * confidence. Both end in a programmatic aggregator rather than another LLM.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Parallelization: Sectioning and Voting", { theme: "nord", layout: "auto", direction: "LR" }, (diag) => {
    let req1!: Shape, guard!: Shape, answer!: Shape, merge1!: Shape;
    let req2!: Shape, v1!: Shape, v2!: Shape, v3!: Shape, merge2!: Shape;
    diag.group("Sectioning: independent subtasks", () => {
      req1 = diag.shape("Request", { icon: "user" });
      guard = diag.shape("LLM A\nguardrail screen", { icon: "shield_check" });
      answer = diag.shape("LLM B\nanswer the query", { icon: "model" });
      merge1 = diag.shape("Aggregate\nblock or release", { icon: "workflow" });
    });
    diag.group("Voting: same task, N runs", () => {
      req2 = diag.shape("Code to review", { icon: "document" });
      v1 = diag.shape("Run 1\nprompt variant A", { icon: "model" });
      v2 = diag.shape("Run 2\nprompt variant B", { icon: "model" });
      v3 = diag.shape("Run 3\nprompt variant C", { icon: "model" });
      merge2 = diag.shape("Aggregate\nmajority / threshold", { icon: "decision" });
    });

    diag.edge("task").connect(req1, guard);
    diag.edge("task").connect(req1, answer);
    diag.edge("safe?").connect(guard, merge1);
    diag.edge("draft").connect(answer, merge1);

    diag.edge().connect(req2, v1);
    diag.edge().connect(req2, v2);
    diag.edge().connect(req2, v3);
    diag.edge("verdict").connect(v1, merge2);
    diag.edge("verdict").connect(v2, merge2);
    diag.edge("verdict").connect(v3, merge2);
  });
}

runIfMain(import.meta.url, diagram);
