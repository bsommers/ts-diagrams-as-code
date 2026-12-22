/**
 * Spec-driven development loop with an AI coding agent.
 *
 * The written specification, not the chat, is the source of truth: it is refined
 * into a technical plan, split into small tasks, implemented one task at a time,
 * and verified against the spec's acceptance criteria. Failed checks go back to
 * the implementation, and a gap in the spec itself goes back to the spec
 * (the flow used by toolkits such as GitHub Spec Kit and Kiro).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Spec-Driven Development Loop", { theme: "pastel_light" }, (diag) => {
    const put = (shape: Shape, col: number, row: number): Shape => shape.at(120 + col * 250, 110 + row * 200, "center");

    const intent = put(diag.shape("Intent\nuser story, constraints", { icon: "user", width: 160, height: 80 }), 0, 0);
    const spec = put(diag.shape("Spec\nrequirements +\nacceptance criteria", { icon: "document", width: 160, height: 90 }), 1, 0);
    const plan = put(diag.shape("Plan\narchitecture, stack,\ninterfaces", { icon: "workflow", width: 160, height: 90 }), 2, 0);
    const tasks = put(diag.shape("Tasks\nsmall, ordered,\ntestable", { icon: "queue", width: 160, height: 90 }), 3, 0);
    const merge = put(diag.shape("Merge", { icon: "shield_check" }), 0, 1);
    const verify = put(diag.shape("Verify\ntests + criteria met?", { kind: "diamond", width: 210, height: 120 }), 1, 1);
    const impl = put(diag.shape("Implement\nagent edits code,\none task at a time", { icon: "agent", width: 170, height: 90 }), 3, 1);

    diag.edge("clarify").connect(intent, spec);
    diag.edge("design").connect(spec, plan);
    diag.edge("decompose").connect(plan, tasks);
    diag.edge("next task").connect(tasks, impl);
    diag.edge("diff + tests").connect(impl, verify);
    diag.edge("pass").connect(verify, merge);
    diag.edge("fail: fix code", { style: "dashed", sourcePort: "south", targetPort: "south" }).connect(verify, impl);
    diag.edge("spec gap: amend", { style: "dashed", sourcePort: "north", targetPort: "south" }).connect(verify, spec);
  });
}

runIfMain(import.meta.url, diagram);
